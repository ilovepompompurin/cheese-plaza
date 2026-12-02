const http = require("http"),
  fs = require("fs"),
  crypto = require("crypto");
const nodemailer = require("nodemailer");
const dns = require("node:dns").promises;
// Check whether an email domain can receive mail
async function validateEmailDomain(email) {
  const domain = email.split("@")[1];

  try {
    const records = await dns.resolveMx(domain);

    return records.some((record) => record.exchange && record.exchange !== ".");
  } catch (error) {
    if (error.code === "ENOTFOUND") return false;

    if (error.code === "ENODATA") {
      try {
        await dns.lookup(domain);
        return true;
      } catch (lookupError) {
        if (lookupError.code === "ENOTFOUND") return false;
        throw lookupError;
      }
    }

    throw error;
  }
}

/* Send transactional emails using Resend */
async function sendRatSocietyEmail(to, subject, text) {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    throw new Error("Resend API key is not configured.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "Rat Society <noreply@mail.ratsociety.net>",
      to: [to],
      subject,
      text,
    }),
  });

  if (!response.ok) {
    throw new Error(`Resend email failed: ${await response.text()}`);
  }

  return response.json();
}
/* Build a Rat Society email verification link */
function createEmailVerificationLink(token) {
  const gameUrl = process.env.PUBLIC_GAME_URL || "https://ratsociety.net";

  const url = new URL(gameUrl);
  url.searchParams.set("verifyEmail", token);

  return url.toString();
}
/* Build a secure password reset link */
function createPasswordResetLink(token) {
  const gameUrl = "https://ratsociety.net";

  const url = new URL(gameUrl);
  url.searchParams.set("resetToken", token);

  return url.toString();
}

/* Generate a secure password reset token */
function generatePasswordResetToken() {
  const token = crypto.randomBytes(32).toString("hex");

  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  return { token, tokenHash };
}

const { Pool } = require("pg");
// PostgreSQL database connection
const db = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl:
        process.env.NODE_ENV === "production"
          ? { rejectUnauthorized: false }
          : undefined,
    })
  : null;

async function initializeDatabase() {
  if (!db) return;

  await db.query(`
    CREATE TABLE IF NOT EXISTS player_accounts (
      id UUID PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
cheese_balance INTEGER NOT NULL DEFAULT 0
        CHECK (cheese_balance >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  // Store each player's selected fur color
  await db.query(`
  ALTER TABLE player_accounts
  ADD COLUMN IF NOT EXISTS fur_color VARCHAR(7)
NOT NULL DEFAULT '#ffffff'
`);
  // Store persistent login tokens for remembered accounts
  await db.query(`
  CREATE TABLE IF NOT EXISTS player_remember_tokens (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL
      REFERENCES player_accounts(id) ON DELETE CASCADE,
    token_hash TEXT UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
  )
`);
  // Store purchased outfits for registered players
  await db.query(`
  CREATE TABLE IF NOT EXISTS player_owned_clothes (
    account_id UUID NOT NULL
      REFERENCES player_accounts(id) ON DELETE CASCADE,
    outfit_id TEXT NOT NULL,
    purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (account_id, outfit_id)
  )
`);
  // Store purchased accessories for registered players
  await db.query(`
  CREATE TABLE IF NOT EXISTS player_owned_accessories (
    account_id UUID NOT NULL
      REFERENCES player_accounts(id) ON DELETE CASCADE,
    accessory_id TEXT NOT NULL,
    purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (account_id, accessory_id)
  )
`);
  // Add email support to existing player accounts
  await db.query(`
    ALTER TABLE player_accounts
    ADD COLUMN IF NOT EXISTS email VARCHAR(254)
  `);

  // Prevent multiple accounts from using the same email
  await db.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS
    player_accounts_email_unique
    ON player_accounts (email)
  `);

  // Store secure, temporary password reset tokens
  await db.query(`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id UUID PRIMARY KEY,
      account_id UUID NOT NULL
        REFERENCES player_accounts(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  // Add email verification status to player accounts
  await db.query(`
  ALTER TABLE player_accounts
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE
`);

  // Store secure email verification tokens
  await db.query(`
  CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL
      REFERENCES player_accounts(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`);
  // Ensure existing verification tables have the used_at column
  await db.query(`
  ALTER TABLE email_verification_tokens
  ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ
`);
  console.log("Cheese Plaza player accounts table: READY");
}

// Test the PostgreSQL connection when the server starts

if (db) {
  db.query("SELECT NOW()")
    .then(async () => {
      console.log("Cheese Plaza database: CONNECTED");

      // Create database tables if they don't exist
      await initializeDatabase();
    })
    .catch((error) => {
      console.error(
        "Cheese Plaza database initialization failed:",
        error.message,
      );
    });
}

// Private administrator configuration
const ADMIN_USERNAME = process.env.CHEESE_ADMIN_USERNAME || "";
const ADMIN_PASSWORD_HASH = process.env.CHEESE_ADMIN_PASSWORD_HASH || "";
// Private administrator sessions
const adminSessions = new Map();
// Authenticated player sessions
const playerSessions = new Map();

/* Limit password reset requests by IP address */
const passwordResetAttempts = new Map();
/* Track email verification resend requests by IP address */
const emailVerificationAttempts = new Map();
/* Track verification resend requests by email address */
const emailVerificationEmailAttempts = new Map();
/* Identify clients behind Render's trusted proxy */
function getRequestIp(req) {
  if (process.env.RENDER_SERVICE_ID) {
    const clientIp = req.headers["cf-connecting-ip"];
    const net = require("node:net");

    if (typeof clientIp === "string" && net.isIP(clientIp.trim()) !== 0) {
      return clientIp.trim();
    }
  }

  return req.socket.remoteAddress || "unknown";
}

function allowPasswordResetRequest(ip) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 5;

  const attempts = (passwordResetAttempts.get(ip) || []).filter(
    (time) => now - time < windowMs,
  );

  if (attempts.length >= maxAttempts) {
    passwordResetAttempts.set(ip, attempts);
    return false;
  }

  attempts.push(now);
  passwordResetAttempts.set(ip, attempts);
  return true;
}
/* Limit email verification requests to 3 per IP every 15 minutes */
function allowEmailVerificationRequest(ip) {
  /* Limit verification resends to 3 requests per email every 15 minutes */

  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 3;

  const attempts = (emailVerificationAttempts.get(ip) || []).filter(
    (time) => now - time < windowMs,
  );

  if (attempts.length >= maxAttempts) {
    emailVerificationAttempts.set(ip, attempts);
    return false;
  }

  attempts.push(now);
  emailVerificationAttempts.set(ip, attempts);

  // Remove expired entries to keep memory usage bounded
  if (emailVerificationAttempts.size > 1000) {
    for (const [key, times] of emailVerificationAttempts) {
      if (times.every((time) => now - time >= windowMs)) {
        emailVerificationAttempts.delete(key);
      }
    }
  }

  return true;
}
function allowEmailVerificationEmailRequest(email) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 3;

  const attempts = (emailVerificationEmailAttempts.get(email) || []).filter(
    (time) => now - time < windowMs,
  );

  if (attempts.length >= maxAttempts) {
    emailVerificationEmailAttempts.set(email, attempts);
    return false;
  }

  attempts.push(now);
  emailVerificationEmailAttempts.set(email, attempts);

  // Clean up expired entries
  for (const [key, times] of emailVerificationEmailAttempts) {
    if (times.every((time) => now - time >= windowMs)) {
      emailVerificationEmailAttempts.delete(key);
    }
  }

  return true;
}
function getPlayerSession(token) {
  if (typeof token !== "string" || !token) {
    return null;
  }

  const session = playerSessions.get(token);
  if (!session) return null;

  // Player sessions expire after 24 hours
  const maxAge = 24 * 60 * 60 * 1000;

  if (Date.now() - session.createdAt > maxAge) {
    playerSessions.delete(token);
    return null;
  }

  return session;
}
// Server-authorized clothing prices
const SERVER_CLOTHING_PRICES = Object.freeze({
  outfit1: 50,
  outfit2: 75,
  outfit3: 100,
  outfit4: 125,
  outfit5: 150,
  outfit6: 175,
  outfit7: 200,
  outfit8: 225,
  outfit9: 250,
});
// Server-authorized accessory prices
const SERVER_ACCESSORY_PRICES = Object.freeze({
  accessory5: 50,
  accessory6: 75,
  accessory7: 100,
  accessory8: 125,
});
// Calculate refunds using trusted server prices
function getClothingRefund(outfitId) {
  if (!Object.hasOwn(SERVER_CLOTHING_PRICES, outfitId)) {
    return null;
  }

  return Math.floor(SERVER_CLOTHING_PRICES[outfitId] * 0.5);
}
// Currency management is reserved for the registered soower account
function canManagePlayerCurrency(token) {
  const session = getPlayerSession(token);

  return (
    session !== null &&
    session.username === "Soower" &&
    session.accountId != null
  );
}

function getAdminSession(token) {
  if (typeof token !== "string" || !token) {
    return null;
  }

  const session = adminSessions.get(token);
  if (!session) return null;

  // Admin sessions expire after 8 hours
  const maxAge = 8 * 60 * 60 * 1000;

  if (Date.now() - session.createdAt > maxAge) {
    adminSessions.delete(token);
    return null;
  }

  return session;
}
function verifyPlayerPassword(password, storedHash) {
  if (typeof password !== "string" || typeof storedHash !== "string") {
    return false;
  }

  const parts = storedHash.split(":");

  if (parts.length !== 2) return false;

  const [saltHex, expectedHex] = parts;

  if (
    !/^[0-9a-f]{32}$/i.test(saltHex) ||
    !/^[0-9a-f]{128}$/i.test(expectedHex)
  ) {
    return false;
  }

  const actual = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), 64);

  return crypto.timingSafeEqual(actual, Buffer.from(expectedHex, "hex"));
}
function hashPlayerPassword(password) {
  const salt = crypto.randomBytes(16);

  const hash = crypto.scryptSync(password, salt, 64);

  return salt.toString("hex") + ":" + hash.toString("hex");
}

function verifyAdminPassword(password) {
  if (!ADMIN_PASSWORD_HASH || typeof password !== "string") {
    return false;
  }

  const [saltHex, expectedHex] = ADMIN_PASSWORD_HASH.split(":");

  if (
    !saltHex ||
    !expectedHex ||
    !/^[0-9a-f]{32}$/i.test(saltHex) ||
    !/^[0-9a-f]{128}$/i.test(expectedHex)
  ) {
    return false;
  }

  const actual = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), 64);

  return crypto.timingSafeEqual(actual, Buffer.from(expectedHex, "hex"));
}

const rooms = new Map();
// Public area spawn locations
const publicAreaSpawns = {
  town: { x: 500, y: 520 },
  beach: { x: 500, y: 450 },
  park: { x: 500, y: 450 },
};

/* Server-side Cheese currency */
const playerCheese = new Map();

function getPlayerCheese(playerId) {
  return playerCheese.get(playerId) ?? 200;
}

function setPlayerCheese(playerId, amount) {
  const balance = Math.max(0, Math.floor(amount));
  playerCheese.set(playerId, balance);
  return balance;
}

const valid = (v, a, d) => (a.includes(v) ? v : d);
const color = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
const items = [
  "🛋️",
  "🛏️",
  "🪴",
  "📺",
  "🪑",
  "🪞",
  "🧸",
  "🖼️",
  "💡",
  "📚",
  "🧀",
];
function style(b) {
  return {
    hat: valid(
      b.hat,
      [
        "none",
        "accessory1",
        "accessory2",
        "accessory3",
        "accessory4",
        "accessory5",
        "accessory6",
        "accessory7",
        "accessory8",
      ],
      "none",
    ),

    shirt: valid(
      b.shirt,
      [
        "none",
        "outfit1",
        "outfit2",
        "outfit3",
        "outfit4",
        "outfit5",
        "outfit6",
        "outfit7",
        "outfit8",
        "outfit9",
      ],
      "none",
    ),

    face: valid(b.face, ["face1", "face2", "face3", "face4"], "face1"),
  };
}
function home(b = {}) {
  return {
    wall: color(b.wall, "#e8c9a7"),
    floor: color(b.floor, "#b88c64"),
    items: Array.isArray(b.items)
      ? b.items
          .slice(0, 30)
          .filter(
            (i) =>
              i &&
              items.includes(i.type) &&
              Number.isFinite(i.x) &&
              Number.isFinite(i.y),
          )
          .map((i) => ({
            type: i.type,
            x: Math.max(35, Math.min(965, i.x)),
            y: Math.max(160, Math.min(560, i.y)),
          }))
      : [],
  };
}

function send(res, obj, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
}
function broadcast(r) {
  const data = JSON.stringify({
    serverTime: Date.now(),
    players: [...r.players.values()].map(
      ({
        id,
        accountId,
        name,
        color,
        x,
        y,
        emote,
        hat,
        shirt,
        face,
        home,
        area,
        bio,
        jumpStartTime,
      }) => ({
        id,
        isGuest: accountId == null,
        name,
        color,
        x,
        y,
        emote,
        hat,
        shirt,
        face,
        home,
        area,
        bio,
        jumpStartTime: jumpStartTime || 0,
      }),
    ),
    chat: r.chat,
  });
  for (const c of r.clients) c.write(`data: ${data}\n\n`);
}
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://localhost");

  // Serve custom game artwork
  if (u.pathname.startsWith("/assets/")) {
    const path = require("path");
    const assetsDir = path.resolve(__dirname, "assets");
    const file = path.resolve(__dirname, "." + u.pathname);

    const types = {
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".webp": "image/webp",
      ".svg": "image/svg+xml",
      ".gif": "image/gif",
    };

    const type = types[path.extname(file).toLowerCase()];

    if (
      !file.startsWith(assetsDir + path.sep) ||
      !type ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    ) {
      res.writeHead(404);
      return res.end("Asset not found");
    }

    res.writeHead(200, { "Content-Type": type });
    return fs.createReadStream(file).pipe(res);
  }

  if (u.pathname === "/css/style.css") {
    res.writeHead(200, {
      "Content-Type": "text/css; charset=utf-8",
    });
    return res.end(fs.readFileSync(__dirname + "/css/style.css"));
  }

  if (u.pathname === "/js/game.js") {
    res.writeHead(200, {
      "Content-Type": "application/javascript; charset=utf-8",
    });
    return res.end(fs.readFileSync(__dirname + "/js/game.js"));
  }

  if (u.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(fs.readFileSync(__dirname + "/index.html"));
  }
  if (u.pathname === "/events") {
    const r = rooms.get(u.searchParams.get("room")),
      p = r?.players.get(u.searchParams.get("id"));
    if (!p) return send(res, { error: "Join first" }, 404);
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    r.clients.add(res);
    broadcast(r);
    const heartbeat = setInterval(() => res.write(": ping\n\n"), 15000);
    res.on("close", () => {
      clearInterval(heartbeat);
      r.clients.delete(res);
    });
    return;
  }
  if (req.method !== "POST") return send(res, { error: "Not found" }, 404);
  let raw = "";
  try {
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 16000) return send(res, { error: "Too large" }, 413);
    }
    const b = JSON.parse(raw);

    // Register a permanent player account
    if (u.pathname === "/account/register" && req.method === "POST") {
      if (!db) {
        return send(
          res,
          { error: "Account registration is unavailable." },
          503,
        );
      }

      const username = String(b.username || "").trim();

      const email = String(b.email || "")
        .trim()
        .toLowerCase();

      const password = b.password;
      // Validate the registration email address
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return send(res, { error: "Please enter a valid email address." }, 400);
      }

      if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
        return send(
          res,
          {
            error: "Username must be 3–20 letters, numbers, or underscores.",
          },
          400,
        );
      }

      if (
        typeof password !== "string" ||
        password.length < 8 ||
        password.length > 128 ||
        !/[A-Z]/.test(password) ||
        !/[^a-zA-Z0-9\s]/.test(password)
      ) {
        return send(
          res,
          {
            error:
              "Password must be 8–128 characters and include at least one uppercase letter and one special character.",
          },
          400,
        );
      }
      // Verify that the email domain can receive mail
      // Limit repeated registration requests
      if (
        !allowEmailVerificationRequest(getRequestIp(req)) ||
        !allowEmailVerificationEmailRequest(email)
      ) {
        return send(
          res,
          {
            error:
              "Too many registration requests. Please try again in 15 minutes.",
          },
          429,
        );
      }
      try {
        if (!(await validateEmailDomain(email))) {
          return send(
            res,
            { error: "Invalid email domain. Please check your email address." },
            400,
          );
        }
      } catch (error) {
        console.error("Email domain validation failed:", error);
        return send(
          res,
          { error: "Unable to validate your email. Please try again later." },
          503,
        );
      }
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        // Check whether the username already has a pending registration
        const existingAccount = await client.query(
          `SELECT id, password_hash, email_verified
   FROM player_accounts
   WHERE LOWER(username) = LOWER($1)
   FOR UPDATE`,
          [username],
        );

        const pendingAccount = existingAccount.rows[0];
        // Protect existing accounts
        if (pendingAccount) {
          if (
            pendingAccount.email_verified ||
            !verifyPlayerPassword(password, pendingAccount.password_hash)
          ) {
            await client.query("ROLLBACK");

            return send(res, { error: "Username already taken." }, 409);
          }
        }
        const id = pendingAccount ? pendingAccount.id : crypto.randomUUID();
        const passwordHash = hashPlayerPassword(password);

        const verificationToken = crypto.randomBytes(32).toString("hex");
        const verificationTokenHash = crypto
          .createHash("sha256")
          .update(verificationToken)
          .digest("hex");

        const verificationExpiresAt = new Date(
          Date.now() + 24 * 60 * 60 * 1000,
        );

        if (pendingAccount) {
          // Update the email for an unverified account
          await client.query(
            `UPDATE player_accounts
     SET email = $1
     WHERE id = $2 AND email_verified = false`,
            [email, id],
          );
        } else {
          // Create a new player account
          await client.query(
            `INSERT INTO player_accounts
     (id, username, email, password_hash)
     VALUES ($1, $2, $3, $4)`,
            [id, username, email, passwordHash],
          );
        }
        // Grant the free starter outfit only to new accounts
        if (!pendingAccount) {
          await client.query(
            `INSERT INTO player_owned_clothes
     (account_id, outfit_id)
     VALUES ($1, $2)`,
            [id, "outfit1"],
          );
        }
        // Remove previous verification links for pending accounts
        if (pendingAccount) {
          await client.query(
            `DELETE FROM email_verification_tokens
     WHERE account_id = $1`,
            [id],
          );
        }
        // Remove old password reset links for pending accounts
        if (pendingAccount) {
          await client.query(
            `DELETE FROM password_reset_tokens
     WHERE account_id = $1`,
            [id],
          );
        }
        await client.query(
          `INSERT INTO email_verification_tokens
   (account_id, token_hash, expires_at)
   VALUES ($1, $2, $3)`,
          [id, verificationTokenHash, verificationExpiresAt],
        );
        await client.query("COMMIT");
        const verificationLink = createEmailVerificationLink(verificationToken);
        try {
          await sendRatSocietyEmail(
            email,
            "🐭 Verify your Rat Society email address",
            `Welcome to Rat Society! 🧀

Thanks for joining our little rat community!

Please verify your email address by visiting this link:

${verificationLink}

This link expires in 24 hours.

If you didn't create a Rat Society account, you can ignore this email.

— The Rat Society Team 🐭`,
          );
        } catch (emailError) {
          console.error("Registration verification email failed:", emailError);

          return send(res, {
            success: true,
            emailVerificationRequired: true,
            message:
              "Your account is pending verification, but we could not send your verification email. Please check your email address and try resending.",
          });
        }
        return send(res, {
          success: true,
          emailVerificationRequired: true,
          message: pendingAccount
            ? "Email updated! Please check your inbox for a new verification link."
            : "Account created. Please verify your email address.",
        });
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Registration rollback failed:", rollbackError);
        }
        if (error.code === "23505") {
          if (error.constraint === "player_accounts_email_unique") {
            return send(res, { error: "Email already registered." }, 409);
          }

          return send(res, { error: "Username already taken." }, 409);
        }

        console.error("Account registration failed:", error);
        return send(res, { error: "Registration failed." }, 500);
      } finally {
        client.release();
      }
    }
    /* Resend a Rat Society email verification link */
    if (
      u.pathname === "/account/resend-verification" &&
      req.method === "POST"
    ) {
      if (!db) {
        return send(res, { error: "Database unavailable." }, 503);
      }

      const email = String(b.email ?? "")
        .trim()
        .toLowerCase();

      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return send(res, { error: "Please enter a valid email address." }, 400);
      }
      // Limit repeated email verification requests
      const requestIp = getRequestIp(req);

      if (!allowEmailVerificationRequest(requestIp)) {
        return send(
          res,
          {
            error:
              "Too many verification requests. Please try again in 15 minutes.",
          },
          429,
        );
      }
      // Also limit requests targeting the same email address
      if (!allowEmailVerificationEmailRequest(email)) {
        return send(
          res,
          {
            error:
              "Too many verification requests. Please try again in 15 minutes.",
          },
          429,
        );
      }
      try {
        const accountResult = await db.query(
          `SELECT id, email_verified
   FROM player_accounts
   WHERE email = $1`,
          [email],
        );

        const account = accountResult.rows[0];

        // Use the same response for unknown and already-verified accounts
        const genericResponse = {
          success: true,
          message:
            "If this email belongs to an unverified Rat Society account, a verification link will be sent.",
        };

        if (!account || account.email_verified === true) {
          return send(res, genericResponse);
        }
        // Generate a secure replacement email verification token
        const verificationToken = crypto.randomBytes(32).toString("hex");

        const verificationTokenHash = crypto
          .createHash("sha256")
          .update(verificationToken)
          .digest("hex");

        const verificationExpiresAt = new Date(
          Date.now() + 24 * 60 * 60 * 1000,
        );
        const client = await db.connect();

        try {
          await client.query("BEGIN");
          // Confirm the account still uses this email address
          const currentAccount = await client.query(
            `SELECT id
   FROM player_accounts
   WHERE id = $1
     AND email = $2
     AND email_verified = false
   FOR UPDATE`,
            [account.id, email],
          );

          if (currentAccount.rows.length === 0) {
            await client.query("ROLLBACK");
            return send(res, genericResponse);
          }
          // Invalidate previous verification tokens for this account
          await client.query(
            `UPDATE email_verification_tokens
   SET used_at = NOW()
   WHERE account_id = $1
     AND used_at IS NULL`,
            [account.id],
          );
          // Store the replacement verification token
          await client.query(
            `INSERT INTO email_verification_tokens
   (account_id, token_hash, expires_at)
   VALUES ($1, $2, $3)`,
            [account.id, verificationTokenHash, verificationExpiresAt],
          );
          await client.query("COMMIT");
        } catch (transactionError) {
          try {
            await client.query("ROLLBACK");
          } catch (rollbackError) {
            console.error("Verification token rollback failed:", rollbackError);
          }

          throw transactionError;
        } finally {
          client.release();
        }
        // Create the replacement verification link
        const verificationLink = createEmailVerificationLink(verificationToken);

        try {
          await sendRatSocietyEmail(
            email,
            "🐭 Verify your Rat Society email address",
            `Hello, fellow rat! 🧀

You requested another email verification link for Rat Society.

Click or copy this link to verify your email address:

${verificationLink}

This link expires in 24 hours.

If you didn't request this email, you can safely ignore it.

— The Rat Society Team 🐭`,
          );
        } catch (emailError) {
          console.error("Resend verification email failed:", emailError);
        }
        return send(res, genericResponse);
      } catch (error) {
        console.error("Resend verification request failed:", error);

        return send(
          res,
          {
            error: "Unable to process verification request. Please try again.",
          },
          500,
        );
      }
    }

    /* Verify a Rat Society account email address */
    if (u.pathname === "/account/verify-email" && req.method === "POST") {
      if (!db) {
        return send(res, { error: "Database unavailable." }, 503);
      }

      const token = String(b?.token ?? "").trim();

      if (!/^[a-f0-9]{64}$/i.test(token)) {
        return send(
          res,
          {
            error: "Invalid email verification token.",
          },
          400,
        );
      }

      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const client = await db.connect();

      try {
        await client.query("BEGIN");

        const result = await client.query(
          `SELECT t.account_id
 FROM email_verification_tokens t
 JOIN player_accounts a ON a.id = t.account_id
 WHERE t.token_hash = $1
   AND t.used_at IS NULL
   AND t.expires_at > NOW()
   AND a.email_verified = false
 FOR UPDATE OF a`,
          [tokenHash],
        );
        if (result.rows.length === 0) {
          await client.query("ROLLBACK");

          return send(
            res,
            { error: "This verification link is invalid or expired." },
            400,
          );
        }
        const accountId = result.rows[0].account_id;
        // Confirm the verification token is still valid
        const validToken = await client.query(
          `SELECT account_id
   FROM email_verification_tokens
   WHERE account_id = $1
     AND token_hash = $2
     AND used_at IS NULL
     AND expires_at > NOW()`,
          [accountId, tokenHash],
        );

        if (validToken.rows.length === 0) {
          await client.query("ROLLBACK");

          return send(
            res,
            { error: "This verification link is invalid or expired." },
            400,
          );
        }

        await client.query(
          `UPDATE player_accounts
   SET email_verified = TRUE
   WHERE id = $1`,
          [accountId],
        );
        // Mark all outstanding verification tokens for this account as used
        await client.query(
          `UPDATE email_verification_tokens
   SET used_at = NOW()
   WHERE account_id = $1
     AND used_at IS NULL`,
          [accountId],
        );
        await client.query("COMMIT");

        return send(res, {
          success: true,
          message: "Email verified successfully! You can now log in.",
        });
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Email verification rollback failed:", rollbackError);
        }

        console.error("Email verification failed:", error);

        return send(
          res,
          { error: "Email verification failed. Please try again." },
          500,
        );
      } finally {
        client.release();
      }
    }
    /* Log out and invalidate an account session */
    if (u.pathname === "/account/logout" && req.method === "POST") {
      if (typeof b.token === "string" && b.token) {
        playerSessions.delete(b.token);
      }

      return send(res, { success: true });
    }

    /* Verify an existing Cheese Plaza account session */
    if (u.pathname === "/account/session" && req.method === "POST") {
      const accountSession = getPlayerSession(b.token);

      if (!accountSession) {
        return send(res, { authenticated: false }, 401);
      }

      try {
        const result = await db.query(
          "SELECT fur_color FROM player_accounts WHERE id = $1",
          [accountSession.accountId],
        );

        if (!result.rows.length) {
          return send(res, { authenticated: false }, 401);
        }

        return send(res, {
          authenticated: true,
          username: accountSession.username,
          fur_color: result.rows[0].fur_color || "#ffffff",
        });
      } catch (error) {
        console.error("Failed to restore account:", error.message);
        return send(res, { error: "Unable to restore account." }, 500);
      }
    }

    // Admin currency management — registered accounts only
    if (u.pathname === "/account/manage-cheese" && req.method === "POST") {
      // Temporary safety lock until currency management is fully tested
      if (process.env.ENABLE_CURRENCY_MANAGER !== "true") {
        return send(
          res,
          { error: "Currency management is not enabled yet." },
          503,
        );
      }
      // Verify that the request comes from the authenticated soower account
      if (!canManagePlayerCurrency(b.token)) {
        return send(res, { error: "Not authorized." }, 403);
      }

      // Require database access
      if (!db) {
        return send(res, { error: "Database unavailable." }, 503);
      }
      // Validate the requested currency adjustment
      const amount = b.amount;
      const action = b.action;

      if (
        !Number.isSafeInteger(amount) ||
        amount < 1 ||
        amount > 1000000 ||
        !["give", "take"].includes(action)
      ) {
        return send(res, { error: "Invalid currency adjustment." }, 400);
      }

      // Find the selected player securely on the server
      let targetPlayer = null;

      for (const room of rooms.values()) {
        const player = room.players.get(b.targetPlayerId);

        if (player) {
          targetPlayer = player;
          break;
        }
      }

      // Only registered players can receive persistent balance changes
      if (!targetPlayer?.accountId) {
        return send(
          res,
          { error: "Target player is not online or is a guest." },
          400,
        );
      }
      // Calculate the balance adjustment
      const change = action === "give" ? amount : -amount;

      try {
        // Update the balance atomically to prevent negative balances
        const result = await db.query(
          `UPDATE player_accounts
   SET cheese_balance = cheese_balance + $1
   WHERE id = $2
     AND cheese_balance::bigint + $1 BETWEEN 0 AND 2147483647
   RETURNING username, cheese_balance`,
          [change, targetPlayer.accountId],
        );

        if (result.rows.length === 0) {
          return send(
            res,
            {
              error:
                "Player not found, insufficient Cheese, or balance limit reached.",
            },
            400,
          );
        }

        return send(res, {
          success: true,
          username: result.rows[0].username,
          cheese_balance: result.rows[0].cheese_balance,
        });
      } catch (error) {
        console.error("Admin currency update failed:", error);
        return send(res, { error: "Currency update failed." }, 500);
      }
    }
    // Check admin permission and retrieve target balance
    if (
      u.pathname === "/account/currency-permission" &&
      req.method === "POST"
    ) {
      const allowed = canManagePlayerCurrency(b.token);

      if (!allowed) {
        return send(res, {
          canManageCurrency: false,
        });
      }

      if (!b.targetUsername) {
        return send(res, {
          canManageCurrency: true,
        });
      }

      if (!db) {
        return send(res, { error: "Database unavailable." }, 503);
      }

      try {
        const result = await db.query(
          `SELECT username, cheese_balance
       FROM player_accounts
       WHERE LOWER(username) = LOWER($1)`,
          [b.targetUsername],
        );

        if (result.rows.length === 0) {
          return send(res, { error: "Player not found." }, 404);
        }

        return send(res, {
          canManageCurrency: true,
          username: result.rows[0].username,
          cheese_balance: result.rows[0].cheese_balance,
        });
      } catch (error) {
        console.error("Admin balance lookup failed:", error);
        return send(res, { error: "Balance lookup failed." }, 500);
      }
    }
    // Retrieve the authenticated player's Cheese balance
    if (u.pathname === "/account/cheese-balance" && req.method === "POST") {
      const accountSession = getPlayerSession(b.token);

      if (!accountSession || accountSession.accountId == null) {
        return send(res, { error: "Not authorized." }, 401);
      }

      if (!db) {
        return send(res, { error: "Database unavailable." }, 503);
      }

      try {
        const result = await db.query(
          `SELECT cheese_balance
       FROM player_accounts
       WHERE id = $1`,
          [accountSession.accountId],
        );

        if (result.rows.length === 0) {
          return send(res, { error: "Account not found." }, 404);
        }

        return send(res, {
          success: true,
          cheese_balance: result.rows[0].cheese_balance,
        });
      } catch (error) {
        console.error("Cheese balance retrieval failed:", error);
        return send(res, { error: "Unable to retrieve balance." }, 500);
      }
    }
    // Purchase an outfit using server-controlled currency
    if (u.pathname === "/account/buy-outfit" && req.method === "POST") {
      const accountSession = getPlayerSession(b.token);

      if (!accountSession || accountSession.accountId == null) {
        return send(res, { error: "Not authorized." }, 401);
      }

      if (!db) {
        return send(res, { error: "Database unavailable." }, 503);
      }

      const outfitId = b.outfitId;

      if (
        typeof outfitId !== "string" ||
        !Object.hasOwn(SERVER_CLOTHING_PRICES, outfitId)
      ) {
        return send(res, { error: "Invalid outfit." }, 400);
      }

      const price = SERVER_CLOTHING_PRICES[outfitId];
      const accountId = accountSession.accountId;
      const client = await db.connect();

      try {
        await client.query("BEGIN");

        const balance = await client.query(
          `UPDATE player_accounts
       SET cheese_balance = cheese_balance - $1
       WHERE id = $2 AND cheese_balance >= $1
       RETURNING cheese_balance`,
          [price, accountId],
        );

        if (balance.rows.length === 0) {
          await client.query("ROLLBACK");
          return send(res, { error: "Not enough Cheese." }, 400);
        }

        const ownership = await client.query(
          `INSERT INTO player_owned_clothes
       (account_id, outfit_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING
       RETURNING outfit_id`,
          [accountId, outfitId],
        );

        if (ownership.rows.length === 0) {
          await client.query("ROLLBACK");
          return send(res, { error: "Outfit already owned." }, 409);
        }

        await client.query("COMMIT");

        return send(res, {
          success: true,
          outfitId,
          cheese_balance: balance.rows[0].cheese_balance,
        });
      } catch (error) {
        await client.query("ROLLBACK");
        console.error("Outfit purchase failed:", error);
        return send(res, { error: "Purchase failed." }, 500);
      } finally {
        client.release();
      }
    }
    // Purchase an accessory using server-controlled currency
    if (u.pathname === "/account/buy-accessory" && req.method === "POST") {
      const accountSession = getPlayerSession(b.token);

      if (!accountSession || accountSession.accountId == null) {
        return send(res, { error: "Not authorized." }, 401);
      }

      if (!db) {
        return send(res, { error: "Database unavailable." }, 503);
      }

      const accessoryId = b.accessoryId;

      if (
        typeof accessoryId !== "string" ||
        !Object.hasOwn(SERVER_ACCESSORY_PRICES, accessoryId)
      ) {
        return send(res, { error: "Invalid accessory." }, 400);
      }

      const price = SERVER_ACCESSORY_PRICES[accessoryId];
      const accountId = accountSession.accountId;
      const client = await db.connect();

      try {
        await client.query("BEGIN");

        const balance = await client.query(
          `UPDATE player_accounts
       SET cheese_balance = cheese_balance - $1
       WHERE id = $2 AND cheese_balance >= $1
       RETURNING cheese_balance`,
          [price, accountId],
        );

        if (balance.rows.length === 0) {
          await client.query("ROLLBACK");
          return send(res, { error: "Not enough Cheese." }, 400);
        }

        const ownership = await client.query(
          `INSERT INTO player_owned_accessories
       (account_id, accessory_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING
       RETURNING accessory_id`,
          [accountId, accessoryId],
        );

        if (ownership.rows.length === 0) {
          await client.query("ROLLBACK");
          return send(res, { error: "Accessory already owned." }, 409);
        }

        await client.query("COMMIT");

        return send(res, {
          success: true,
          accessoryId,
          cheese_balance: balance.rows[0].cheese_balance,
        });
      } catch (error) {
        await client.query("ROLLBACK");
        console.error("Accessory purchase failed:", error);
        return send(res, { error: "Purchase failed." }, 500);
      } finally {
        client.release();
      }
    }
    // Sell an outfit using server-controlled refunds
    if (u.pathname === "/account/sell-outfit" && req.method === "POST") {
      const accountSession = getPlayerSession(b.token);

      if (!accountSession || accountSession.accountId == null) {
        return send(res, { error: "Not authorized." }, 401);
      }

      if (!db) {
        return send(res, { error: "Database unavailable." }, 503);
      }

      const outfitId = b.outfitId;

      if (
        typeof outfitId !== "string" ||
        !Object.hasOwn(SERVER_CLOTHING_PRICES, outfitId)
      ) {
        return send(res, { error: "Invalid outfit." }, 400);
      }

      const refund = Math.floor(SERVER_CLOTHING_PRICES[outfitId] * 0.5);
      const accountId = accountSession.accountId;
      const client = await db.connect();

      try {
        await client.query("BEGIN");

        const balance = await client.query(
          `UPDATE player_accounts
       SET cheese_balance = cheese_balance + $1
       WHERE id = $2
       AND cheese_balance <= 2147483647 - $1
       RETURNING cheese_balance`,
          [refund, accountId],
        );

        if (balance.rows.length === 0) {
          await client.query("ROLLBACK");
          return send(res, { error: "Balance update failed." }, 400);
        }

        const ownership = await client.query(
          `DELETE FROM player_owned_clothes
       WHERE account_id = $1 AND outfit_id = $2
       RETURNING outfit_id`,
          [accountId, outfitId],
        );

        if (ownership.rows.length === 0) {
          await client.query("ROLLBACK");
          return send(res, { error: "Outfit not owned." }, 400);
        }

        await client.query("COMMIT");

        return send(res, {
          success: true,
          outfitId,
          refund,
          cheese_balance: balance.rows[0].cheese_balance,
        });
      } catch (error) {
        await client.query("ROLLBACK");
        console.error("Outfit sale failed:", error);
        return send(res, { error: "Sale failed." }, 500);
      } finally {
        client.release();
      }
    }
    // Sell an accessory using server-controlled refunds
    if (u.pathname === "/account/sell-accessory" && req.method === "POST") {
      const accountSession = getPlayerSession(b.token);

      if (!accountSession || accountSession.accountId == null) {
        return send(res, { error: "Not authorized." }, 401);
      }

      if (!db) {
        return send(res, { error: "Database unavailable." }, 503);
      }

      const accessoryId = b.accessoryId;

      if (
        typeof accessoryId !== "string" ||
        !Object.hasOwn(SERVER_ACCESSORY_PRICES, accessoryId)
      ) {
        return send(res, { error: "Invalid accessory." }, 400);
      }

      const refund = Math.floor(SERVER_ACCESSORY_PRICES[accessoryId] * 0.5);

      const accountId = accountSession.accountId;
      const client = await db.connect();

      try {
        await client.query("BEGIN");

        const balance = await client.query(
          `UPDATE player_accounts
       SET cheese_balance = cheese_balance + $1
       WHERE id = $2
       AND cheese_balance <= 2147483647 - $1
       RETURNING cheese_balance`,
          [refund, accountId],
        );

        if (balance.rows.length === 0) {
          await client.query("ROLLBACK");
          return send(res, { error: "Balance update failed." }, 400);
        }

        const ownership = await client.query(
          `DELETE FROM player_owned_accessories
       WHERE account_id = $1 AND accessory_id = $2
       RETURNING accessory_id`,
          [accountId, accessoryId],
        );

        if (ownership.rows.length === 0) {
          await client.query("ROLLBACK");
          return send(res, { error: "Accessory not owned." }, 400);
        }

        await client.query("COMMIT");

        return send(res, {
          success: true,
          accessoryId,
          refund,
          cheese_balance: balance.rows[0].cheese_balance,
        });
      } catch (error) {
        await client.query("ROLLBACK");
        console.error("Accessory sale failed:", error);
        return send(res, { error: "Sale failed." }, 500);
      } finally {
        client.release();
      }
    }
    // Retrieve outfits owned by the authenticated player
    if (u.pathname === "/account/owned-clothes" && req.method === "POST") {
      const accountSession = getPlayerSession(b.token);

      if (!accountSession || accountSession.accountId == null) {
        return send(res, { error: "Not authorized." }, 401);
      }

      if (!db) {
        return send(res, { error: "Database unavailable." }, 503);
      }

      try {
        const result = await db.query(
          `SELECT outfit_id
       FROM player_owned_clothes
       WHERE account_id = $1
       ORDER BY purchased_at`,
          [accountSession.accountId],
        );

        return send(res, {
          success: true,
          ownedClothes: result.rows.map((row) => row.outfit_id),
        });
      } catch (error) {
        console.error("Outfit retrieval failed:", error);
        return send(res, { error: "Unable to load outfits." }, 500);
      }
    }
    // Retrieve accessories owned by the authenticated player
    if (u.pathname === "/account/owned-accessories" && req.method === "POST") {
      const accountSession = getPlayerSession(b.token);

      if (!accountSession || accountSession.accountId == null) {
        return send(res, { error: "Not authorized." }, 401);
      }

      if (!db) {
        return send(res, { error: "Database unavailable." }, 503);
      }

      try {
        const result = await db.query(
          `SELECT accessory_id
       FROM player_owned_accessories
       WHERE account_id = $1
       ORDER BY purchased_at`,
          [accountSession.accountId],
        );

        return send(res, {
          success: true,
          ownedAccessories: result.rows.map((row) => row.accessory_id),
        });
      } catch (error) {
        console.error("Accessory retrieval failed:", error);
        return send(res, { error: "Unable to load accessories." }, 500);
      }
    }
    /* Reset a Rat Society account password */
    if (u.pathname === "/account/reset-password" && req.method === "POST") {
      // Keep password resets disabled outside testing mode
      if (process.env.PASSWORD_RESET_TESTING !== "true") {
        return send(
          res,
          {
            error: "Password recovery is temporarily unavailable.",
          },
          503,
        );
      }

      if (!db) {
        return send(res, { error: "Password reset is unavailable." }, 503);
      }

      const token = b.token;
      const newPassword = b.password;

      if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) {
        return send(res, { error: "Invalid reset request." }, 400);
      }

      if (
        typeof newPassword !== "string" ||
        newPassword.length < 8 ||
        newPassword.length > 128 ||
        !/[A-Z]/.test(newPassword) ||
        !/[^a-zA-Z0-9\s]/.test(newPassword)
      ) {
        return send(
          res,
          {
            error:
              "Password must be 8–128 characters and include at least one uppercase letter and one special character.",
          },
          400,
        );
      }

      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

      const client = await db.connect();

      try {
        await client.query("BEGIN");

        // Lock the reset token to prevent simultaneous reuse
        const result = await client.query(
          `SELECT t.account_id
 FROM password_reset_tokens t
 JOIN player_accounts a ON a.id = t.account_id
 WHERE t.token_hash = $1
   AND t.used_at IS NULL
   AND t.expires_at > NOW()
   AND a.email_verified = true
 FOR UPDATE OF a`,
          [tokenHash],
        );

        if (result.rows.length === 0) {
          await client.query("ROLLBACK");
          return send(
            res,
            {
              error: "This reset link is invalid or expired.",
            },
            400,
          );
        }

        const accountId = result.rows[0].account_id;
        // Confirm the reset token is still valid
        const validResetToken = await client.query(
          `SELECT account_id
   FROM password_reset_tokens
   WHERE account_id = $1
     AND token_hash = $2
     AND used_at IS NULL
     AND expires_at > NOW()`,
          [accountId, tokenHash],
        );

        if (validResetToken.rows.length === 0) {
          await client.query("ROLLBACK");

          return send(
            res,
            { error: "This reset link is invalid or expired." },
            400,
          );
        }
        const passwordHash = hashPlayerPassword(newPassword);

        await client.query(
          `UPDATE player_accounts
       SET password_hash = $1
       WHERE id = $2`,
          [passwordHash, accountId],
        );

        // Invalidate all outstanding reset links for this account
        await client.query(
          `UPDATE password_reset_tokens
       SET used_at = NOW()
       WHERE account_id = $1 AND used_at IS NULL`,
          [accountId],
        );
        // Revoke all remembered logins after a password reset
        await client.query(
          `DELETE FROM player_remember_tokens
   WHERE account_id = $1`,
          [accountId],
        );
        await client.query("COMMIT");

        // Invalidate existing in-memory login sessions
        for (const [sessionToken, playerSession] of playerSessions) {
          if (playerSession.accountId === accountId) {
            playerSessions.delete(sessionToken);
          }
        }

        return send(res, {
          success: true,
          message: "Password updated. You can now log in.",
        });
      } catch (error) {
        await client.query("ROLLBACK");
        console.error("Password reset failed:", error);
        return send(res, { error: "Password reset failed." }, 500);
      } finally {
        client.release();
      }
    }

    /* Request a Cheese Plaza password reset */
    if (u.pathname === "/account/forgot-password" && req.method === "POST") {
      // Keep password recovery disabled until testing is enabled
      if (process.env.PASSWORD_RESET_TESTING !== "true") {
        return send(
          res,
          {
            error: "Password recovery is temporarily unavailable.",
          },
          503,
        );
      }

      // Standard response that does not reveal account existence
      const resetRequestResponse = {
        success: true,
        message:
          "If an account exists with that email, reset instructions will be sent.",
      };

      /* Identify requests without trusting user-supplied IP headers */
      const clientIp = req.socket.remoteAddress || "unknown";

      // Limit requests without revealing whether an account exists
      if (!allowPasswordResetRequest(clientIp)) {
        return send(res, resetRequestResponse);
      }

      const email = String(b.email || "")
        .trim()
        .toLowerCase();

      if (!email || email.length > 254) {
        return send(res, { error: "Please enter a valid email address." }, 400);
      }
      try {
        // Look up the account associated with this email
        if (db) {
          const result = await db.query(
            "SELECT id FROM player_accounts WHERE email = $1 AND email_verified = true",
            [email],
          );

          if (result.rows.length > 0) {
            // Generate a secure token for the registered account

            // Allow one password reset request every 5 minutes
            const recentReset = await db.query(
              `SELECT 1
         FROM password_reset_tokens
         WHERE account_id = $1
           AND created_at > NOW() - INTERVAL '5 minutes'
         LIMIT 1`,
              [result.rows[0].id],
            );

            if (recentReset.rows.length > 0) {
              return send(res, resetRequestResponse);
            }

            const { token, tokenHash } = generatePasswordResetToken();

            // Store only the hash, with a 30-minute expiration
            await db.query(
              `INSERT INTO password_reset_tokens
         (id, account_id, token_hash, expires_at)
         VALUES ($1, $2, $3, NOW() + INTERVAL '30 minutes')`,
              [crypto.randomUUID(), result.rows[0].id, tokenHash],
            );

            // Build the secure password reset link
            const resetLink = createPasswordResetLink(token);

            // Email the reset link to the registered account

            try {
              await sendRatSocietyEmail(
                email,
                "Reset your Rat Society password",
                `Someone requested a password reset for your Rat Society account.

Use this link to create a new password:

${resetLink}

This link expires in 30 minutes and can only be used once.

If you did not request this, you can ignore this email.`,
              );
            } catch (error) {
              // Remove the unused token if email delivery fails
              try {
                await db.query(
                  "DELETE FROM password_reset_tokens WHERE token_hash = $1",
                  [tokenHash],
                );
              } catch {
                console.error("Failed to clean up undelivered reset token.");
              }

              // Never log the email address, token, or reset link
              console.error("Password reset email delivery failed.");
            }
          }
        }
      } catch (error) {
        console.error("Password recovery database operation failed.");
        return send(
          res,
          {
            error: "Password recovery is temporarily unavailable.",
          },
          503,
        );
      }

      // Do not reveal whether an email address is registered
      return send(res, resetRequestResponse);
    }
    // Read the remembered login cookie for a specific account
    function getRememberedToken(req, accountId) {
      const cookieName = `rat_remember_${accountId}=`;
      const cookies = (req.headers.cookie || "").split(";");

      const cookie = cookies
        .map((value) => value.trim())
        .find((value) => value.startsWith(cookieName));

      if (!cookie) return null;

      const token = cookie.slice(cookieName.length);

      return /^[a-f0-9]{64}$/.test(token) ? token : null;
    }
    // Forget a remembered account on this browser
    if (u.pathname === "/account/forget-remembered" && req.method === "POST") {
      if (!db) {
        return send(res, { error: "Service unavailable." }, 503);
      }

      const accountId = String(b.accountId || "");

      if (!/^[a-f0-9-]{36}$/i.test(accountId)) {
        return send(res, { error: "Invalid account." }, 400);
      }

      const rememberToken = getRememberedToken(req, accountId);

      try {
        if (rememberToken) {
          const tokenHash = crypto
            .createHash("sha256")
            .update(rememberToken)
            .digest("hex");

          await db.query(
            `DELETE FROM player_remember_tokens
         WHERE account_id::text = $1
         AND token_hash = $2`,
            [accountId, tokenHash],
          );
        }

        res.setHeader(
          "Set-Cookie",
          `rat_remember_${accountId}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${
            process.env.NODE_ENV === "production" ? "; Secure" : ""
          }`,
        );

        return send(res, { success: true });
      } catch (error) {
        console.error("Forget account failed:", error.message);
        return send(res, { error: "Unable to forget account." }, 500);
      }
    }
    // Log in using a remembered account
    if (u.pathname === "/account/remembered-login" && req.method === "POST") {
      if (!db) {
        return send(res, { error: "Login unavailable." }, 503);
      }

      const accountId = String(b.accountId || "");

      const rememberToken = getRememberedToken(req, accountId);

      if (!rememberToken) {
        return send(
          res,
          {
            error:
              "Your remembered login has expired. Please enter your password again.",
            rememberedLoginExpired: true,
          },
          401,
        );
      }

      const tokenHash = crypto
        .createHash("sha256")
        .update(rememberToken)
        .digest("hex");

      try {
        const result = await db.query(
          `SELECT a.id, a.username, a.cheese_balance, a.fur_color
       FROM player_remember_tokens t
       JOIN player_accounts a ON a.id = t.account_id
       WHERE a.id::text = $1
       AND t.token_hash = $2
       AND t.expires_at > NOW()
       AND a.email_verified = TRUE`,
          [accountId, tokenHash],
        );

        const account = result.rows[0];

        if (!account) {
          return send(
            res,
            {
              error:
                "Your remembered login has expired. Please enter your password again.",
              rememberedLoginExpired: true,
            },
            401,
          );
        }

        const token = crypto.randomBytes(32).toString("hex");

        playerSessions.set(token, {
          accountId: account.id,
          username: account.username,
          createdAt: Date.now(),
        });

        return send(res, {
          success: true,
          token,
          account,
        });
      } catch (error) {
        console.error("Remembered account login failed:", error.message);
        return send(res, { error: "Login failed." }, 500);
      }
    }
    // Authenticate a returning player
    if (u.pathname === "/account/login" && req.method === "POST") {
      if (!db) {
        return send(res, { error: "Account login is unavailable." }, 503);
      }

      const username = String(b.username || "").trim();
      const password = b.password;
      const rememberMe = b.rememberMe === true;

      if (
        typeof password !== "string" ||
        !/^[a-zA-Z0-9_]{3,20}$/.test(username)
      ) {
        return send(res, { error: "Invalid credentials." }, 401);
      }

      try {
        const result = await db.query(
          `SELECT id, username, password_hash, cheese_balance, email_verified, fur_color
 FROM player_accounts
 WHERE username = $1`,
          [username],
        );

        const account = result.rows[0];

        if (
          !account ||
          !verifyPlayerPassword(password, account.password_hash)
        ) {
          return send(res, { error: "Invalid credentials." }, 401);
        }
        // Require email verification before allowing login
        if (account.email_verified !== true) {
          return send(
            res,
            {
              error: "Please verify your email address before logging in.",
              emailVerificationRequired: true,
            },
            403,
          );
        }
        // Generate a persistent token when Remember Me is selected
        let rememberToken = null;

        if (rememberMe) {
          rememberToken = crypto.randomBytes(32).toString("hex");

          const rememberTokenHash = crypto
            .createHash("sha256")
            .update(rememberToken)
            .digest("hex");

          await db.query(
            `INSERT INTO player_remember_tokens
     (id, account_id, token_hash, expires_at)
     VALUES ($1, $2, $3, NOW() + INTERVAL '30 days')`,
            [crypto.randomUUID(), account.id, rememberTokenHash],
          );
          res.setHeader(
            "Set-Cookie",
            `rat_remember_${account.id}=${rememberToken}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000${
              process.env.NODE_ENV === "production" ? "; Secure" : ""
            }`,
          );
        }
        // Create a secure session for this player
        const token = crypto.randomBytes(32).toString("hex");

        playerSessions.set(token, {
          accountId: account.id,
          username: account.username,
          createdAt: Date.now(),
        });

        return send(res, {
          success: true,
          token,
          account: {
            id: account.id,
            username: account.username,
            cheese_balance: account.cheese_balance,
            fur_color: account.fur_color,
          },
        });
      } catch (error) {
        console.error("Account login failed:", error.message);
        return send(res, { error: "Login failed." }, 500);
      }
    }

    // Private administrator authentication
    if (u.pathname === "/admin/login" && req.method === "POST") {
      const validUsername =
        typeof b.username === "string" &&
        b.username === ADMIN_USERNAME &&
        ADMIN_USERNAME.length > 0;

      const validPassword = verifyAdminPassword(b.password);

      if (!validUsername || !validPassword) {
        return send(res, { error: "Invalid credentials" }, 401);
      }

      // Generate a private, unpredictable admin token
      const token = crypto.randomBytes(32).toString("hex");

      adminSessions.set(token, {
        username: ADMIN_USERNAME,
        createdAt: Date.now(),
      });

      return send(res, { token });
    }
    // Check administrator authentication
    if (u.pathname === "/admin/status" && req.method === "POST") {
      const admin = getAdminSession(b.token);

      if (!admin) {
        return send(res, { authenticated: false }, 401);
      }

      return send(res, { authenticated: true });
    }

    /* List active Cheese Plaza rooms */
    if (u.pathname === "/rooms" && req.method === "POST") {
      const activeRooms = [...rooms.entries()]
        .filter(([code, room]) => code === "PLAZA" || room.players.size > 0)
        .map(([code, room]) => ({
          code,
          players: room.players.size,
        }));

      // Always include PLAZA, even when nobody is online
      if (!activeRooms.some((room) => room.code === "PLAZA")) {
        activeRooms.push({ code: "PLAZA", players: 0 });
      }

      // Keep PLAZA at the top of the list
      activeRooms.sort((a, b) =>
        a.code === "PLAZA"
          ? -1
          : b.code === "PLAZA"
            ? 1
            : b.players - a.players,
      );

      return send(res, { rooms: activeRooms });
    }
    // Verify that a player owns the requested outfit
    async function canEquipOutfit(accountId, outfitId) {
      if (outfitId === "none") return true;

      if (!accountId || !db) return false;

      if (
        typeof outfitId !== "string" ||
        !Object.hasOwn(SERVER_CLOTHING_PRICES, outfitId)
      ) {
        return false;
      }

      try {
        const result = await db.query(
          `SELECT 1 FROM player_owned_clothes
       WHERE account_id = $1 AND outfit_id = $2`,
          [accountId, outfitId],
        );

        return result.rows.length > 0;
      } catch (error) {
        console.error("Outfit ownership check failed:", error);
        return false;
      }
    }
    // Verify that a player can equip the requested accessory
    async function canEquipAccessory(accountId, accessoryId) {
      const freeAccessories = [
        "none",
        "accessory1",
        "accessory2",
        "accessory3",
        "accessory4",
      ];

      if (freeAccessories.includes(accessoryId)) return true;

      const paidAccessories = [
        "accessory5",
        "accessory6",
        "accessory7",
        "accessory8",
      ];

      if (!paidAccessories.includes(accessoryId)) return false;

      if (!accountId || !db) return false;

      try {
        const result = await db.query(
          `SELECT 1 FROM player_owned_accessories
       WHERE account_id = $1 AND accessory_id = $2`,
          [accountId, accessoryId],
        );

        return result.rows.length > 0;
      } catch (error) {
        console.error("Accessory ownership check failed:", error);
        return false;
      }
    }
    // Regular player login
    if (u.pathname === "/join") {
      console.log("Player joining with outfit:", b.shirt);

      const room =
        String(b.room || "PLAZA")
          .toUpperCase()
          .replace(/[^A-Z0-9-]/g, "")
          .slice(0, 20) || "PLAZA";
      let r = rooms.get(room);
      if (!r) {
        if (rooms.size >= 100) return send(res, { error: "Server full" }, 503);
        r = { players: new Map(), clients: new Set(), chat: [] };
        rooms.set(room, r);
      }
      if (r.players.size >= 40) return send(res, { error: "Room full" }, 409);

      // Identify a player using their authenticated account session
      const accountSession = getPlayerSession(b.accountToken);
      const accountId = accountSession?.accountId ?? null;
      // Validate the player's equipped outfit before joining
      const joiningStyle = style(b);

      if (!(await canEquipOutfit(accountId, joiningStyle.shirt))) {
        joiningStyle.shirt = "none";
      }
      // Validate the player's equipped accessory before joining
      if (!(await canEquipAccessory(accountId, joiningStyle.hat))) {
        joiningStyle.hat = "none";
      }
      const id = crypto.randomUUID();
      // Temporary account identifier (not yet authenticated)

      let color = /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : "#ffffff";

      // Load saved fur color for registered players
      if (accountId && db) {
        try {
          const result = await db.query(
            "SELECT fur_color FROM player_accounts WHERE id = $1",
            [accountId],
          );

          color = result.rows[0]?.fur_color || "#ffffff";
        } catch (error) {
          console.error("Failed to load fur color:", error.message);
          return send(res, { error: "Unable to load fur color." }, 500);
        }
      }

      joiningStyle.color = color;
      r.players.set(id, {
        id,
        accountId,
        name:
          String(b.name || "Guest")
            .trim()
            .slice(0, 20) || "Guest",
        color,
        // Initial spawn at the bottom-center of the Shopping District
        x: 500,
        y: 520,
        last: Date.now(),
        emote: "",
        ...joiningStyle,
        home: home(b.home),
        area: "town",
      });
      broadcast(r);
      return send(res, { id, room });
    }
    const r = rooms.get(b.room),
      p = r?.players.get(b.id);
    if (!p) return send(res, { error: "Session expired" }, 404);
    p.last = Date.now();
    if (u.pathname === "/move") {
      if (Number.isFinite(b.x) && Number.isFinite(b.y)) {
        p.x = Math.max(25, Math.min(975, b.x));
        p.y = Math.max(25, Math.min(575, b.y));
      }
    } else if (u.pathname === "/jump") {
      const now = Date.now();

      // Prevent double jumping and jump spamming
      if (now - (p.jumpStartTime || 0) >= 650) {
        p.jumpStartTime = now;
      }
    } else if (u.pathname === "/area") {
      // Check whether the destination is a public area
      if (Object.hasOwn(publicAreaSpawns, b.area)) {
        const spawn = publicAreaSpawns[b.area];

        p.area = b.area;
        p.x = spawn.x;
        p.y = spawn.y;
      } else if (r.players.has(b.area)) {
        // Player home
        p.area = b.area;
        p.x = 500;
        p.y = 350;
      } else {
        return send(res, { error: "Unknown destination." }, 400);
      }
    } else if (u.pathname === "/style") {
      // Validate outfit ownership before updating appearance
      const requestedStyle = style(b);

      if (!(await canEquipOutfit(p.accountId, requestedStyle.shirt))) {
        return send(
          res,
          {
            error: "You do not own this outfit.",
          },
          403,
        );
      }
      // Validate accessory ownership
      if (!(await canEquipAccessory(p.accountId, requestedStyle.hat))) {
        return send(
          res,
          {
            error: "You do not own this accessory.",
          },
          403,
        );
      }
      // Validate the selected fur color
      const selectedColor = color(b.color, p.color);

      // Save fur color for registered accounts
      if (p.accountId && db) {
        try {
          await db.query(
            `UPDATE player_accounts
       SET fur_color = $1
       WHERE id = $2`,
            [selectedColor, p.accountId],
          );
        } catch (error) {
          console.error("Failed to save fur color:", error.message);
          return send(res, { error: "Unable to save fur color." }, 500);
        }
      }

      // Update the player's appearance
      Object.assign(p, requestedStyle);
      p.color = selectedColor;
    } else if (u.pathname === "/bio") {
      // Save the player's biography on the multiplayer server
      p.bio = String(b.bio || "")
        .trim()
        .slice(0, 200);
    } else if (u.pathname === "/chat") {
      const msg = String(b.text || "")
        .trim()
        .slice(0, 200);
      if (msg && Date.now() - (p.lastChat || 0) > 700) {
        p.lastChat = Date.now();
        r.chat.push({ name: p.name, text: msg, time: Date.now() });
        r.chat = r.chat.slice(-40);
      }
    } else if (u.pathname === "/emote") {
      p.emote = ["👋", "❤️", "😂", "🎉", "🧀"].includes(b.emote) ? b.emote : "";
      p.emoteUntil = Date.now() + 3000;
    } else if (u.pathname === "/leave") {
      r.players.delete(p.id);
    } else if (u.pathname !== "/ping")
      return send(res, { error: "Not found" }, 404);
    broadcast(r);
    send(res, { ok: true });
  } catch (e) {
    console.error("Request failed:", {
      path: u.pathname,
      message: e.message,
      code: e.code,
    });

    send(res, { error: "Invalid request" }, 400);
  }
});
setInterval(() => {
  for (const [key, r] of rooms) {
    let changed = false;
    for (const [id, p] of r.players) {
      if (Date.now() - p.last > 45000) {
        r.players.delete(id);
        changed = true;
      } else if (p.emote && Date.now() > p.emoteUntil) {
        p.emote = "";
        changed = true;
      }
    }
    if (changed) broadcast(r);
    if (!r.players.size && !r.clients.size) rooms.delete(key);
  }
}, 2000);
server.listen(process.env.PORT || 3000, "0.0.0.0", () =>
  console.log("Cheese Plaza: http://localhost:" + (process.env.PORT || 3000)),
);
