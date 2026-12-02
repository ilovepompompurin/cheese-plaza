const playerDirections = new Map();

// Character artwork
const characterImage = new Image();
characterImage.src = "/assets/characters/base.png";

// Shopping District background
const townImage = new Image();
townImage.src = "/assets/maps/town.png";
// Beach umbrella foreground
const beachUmbrellaImage = new Image();
beachUmbrellaImage.src = "/assets/maps/beach/canopy.webp";
// Beach umbrella pole layer
const beachUmbrellaPoleImage = new Image();
beachUmbrellaPoleImage.src = "/assets/maps/beach/pole.webp";
// Beach water animation frames
const beachWaveFrames = [];

for (let i = 1; i <= 4; i++) {
  const frame = new Image();
  frame.src = `/assets/maps/beach/wave-${i}.png`;
  beachWaveFrames.push(frame);
}

const beachWaveFrameDuration = 300;

// Cane's Threads dressing room background
const clothingRoomImage = new Image();
clothingRoomImage.src = "/assets/maps/shops/clothing-room.png";
// Clothing catalog artwork
const clothingCatalogImg = new Image();
clothingCatalogImg.src = "/assets/ui/clothing-catalog.png";
// Custom Buy/Equip button artwork
const clothingButtonsImg = new Image();
clothingButtonsImg.src = "/assets/ui/clothing-buttons.png";
// Cane's Threads NPC

const caneDialogue = [
  "Hellooo Darling! You look fabulous today!",
  "Looking for something spicy or sweet? I have both!",
  "Come back again Darling! *giggles*",
];

let caneDialogueIndex = 0;

const clothingNPC = new Image();
clothingNPC.src = "/assets/npcs/clothing-shopkeeper.png";
// Accessory catalog data
const accessoryCatalog = [
  {
    id: "accessory5",
    name: "Accessory 5",
    price: 50,
    image: "/assets/characters/accessories/accessory5.png",
  },
  {
    id: "accessory6",
    name: "Accessory 6",
    price: 75,
    image: "/assets/characters/accessories/accessory6.png",
  },
  {
    id: "accessory7",
    name: "Accessory 7",
    price: 100,
    image: "/assets/characters/accessories/accessory7.png",
  },
  {
    id: "accessory8",
    name: "Accessory 8",
    price: 125,
    image: "/assets/characters/accessories/accessory8.png",
  },
];
// Clothing catalog data
const clothingCatalog = [
  {
    id: "outfit1",
    name: "Outfit 1",
    price: 50,
    image: "/assets/catalog/clothing/outfit1.png",
  },
  {
    id: "outfit2",
    name: "Outfit 2",
    price: 75,
    image: "/assets/catalog/clothing/outfit2.png",
  },
  {
    id: "outfit3",
    name: "Outfit 3",
    price: 100,
    image: "/assets/catalog/clothing/outfit3.png",
  },

  {
    id: "outfit4",
    name: "Outfit 4",
    price: 125,
    image: "/assets/catalog/clothing/outfit4.png",
  },
  {
    id: "outfit5",
    name: "Outfit 5",
    price: 150,
    image: "/assets/catalog/clothing/outfit5.png",
  },
  {
    id: "outfit6",
    name: "Outfit 6",
    price: 175,
    image: "/assets/catalog/clothing/outfit6.png",
  },
  {
    id: "outfit7",
    name: "Outfit 7",
    price: 200,
    image: "/assets/catalog/clothing/outfit7.png",
  },
  {
    id: "outfit8",
    name: "Outfit 8",
    price: 225,
    image: "/assets/catalog/clothing/outfit8.png",
  },
  {
    id: "outfit9",
    name: "Outfit 9",
    price: 250,
    image: "/assets/catalog/clothing/outfit9.png",
  },
];
// Clothing catalog pagination
let clothingPage = 0;
const clothingItemsPerPage = 9;
// Automatically crop transparent accessory artwork
function cropAccessoryThumbnail(image) {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;

  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0);

  const { width, height } = canvas;
  const pixels = ctx.getImageData(0, 0, width, height).data;

  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = pixels[(y * width + x) * 4 + 3];

      if (alpha > 0) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }

  if (right < left || bottom < top) return image.src;

  const cropped = document.createElement("canvas");
  cropped.width = right - left + 1;
  cropped.height = bottom - top + 1;

  cropped
    .getContext("2d")
    .drawImage(
      canvas,
      left,
      top,
      cropped.width,
      cropped.height,
      0,
      0,
      cropped.width,
      cropped.height,
    );

  // Remove completely transparent columns
  const cropCtx = cropped.getContext("2d");
  const cropPixels = cropCtx.getImageData(
    0,
    0,
    cropped.width,
    cropped.height,
  ).data;

  const visibleColumns = [];

  for (let x = 0; x < cropped.width; x++) {
    for (let y = 0; y < cropped.height; y++) {
      if (cropPixels[(y * cropped.width + x) * 4 + 3] > 0) {
        visibleColumns.push(x);
        break;
      }
    }
  }

  const compressed = document.createElement("canvas");
  const gap = 12;

  compressed.width = visibleColumns.length + gap;
  compressed.height = cropped.height;

  const compressedCtx = compressed.getContext("2d");

  let destinationX = 0;
  let gapAdded = false;

  visibleColumns.forEach((x, i) => {
    if (!gapAdded && i > 0 && x - visibleColumns[i - 1] > 12) {
      destinationX += gap;
      gapAdded = true;
    }

    compressedCtx.drawImage(
      cropped,
      x,
      0,
      1,
      cropped.height,
      destinationX,
      0,
      1,
      cropped.height,
    );

    destinationX++;
  });

  return gapAdded
    ? compressed.toDataURL("image/png")
    : cropped.toDataURL("image/png");
}

function renderClothingCatalog() {
  const container = $("clothingItems");
  container.innerHTML = "";

  $("shopCoins").textContent = coins;

  // Combine clothing and accessories into one shop catalog
  const shopCatalog = [...clothingCatalog, ...accessoryCatalog];
  // Calculate available catalog pages
  const totalPages = Math.max(
    1,
    Math.ceil(shopCatalog.length / clothingItemsPerPage),
  );

  clothingPage = Math.max(0, Math.min(clothingPage, totalPages - 1));
  // Update catalog pagination controls
  $("clothingPageLabel").textContent = `${clothingPage + 1} / ${totalPages}`;

  $("clothingPrev").disabled = clothingPage === 0;
  $("clothingNext").disabled = clothingPage >= totalPages - 1;

  // Display only 9 items per page
  const startIndex = clothingPage * clothingItemsPerPage;
  const pageItems = shopCatalog.slice(
    startIndex,
    startIndex + clothingItemsPerPage,
  );

  pageItems.forEach((item) => {
    const isAccessory = item.id.startsWith("accessory");

    const owned = isAccessory
      ? ownedAccessories.includes(item.id)
      : ownedClothes.includes(item.id);

    const card = document.createElement("div");
    card.className = "clothing-item";

    // Apply separate styling to accessory items
    if (item.id.startsWith("accessory")) {
      card.classList.add("accessory-item");
    }

    const image = document.createElement("img");
    image.alt = item.name;

    // Automatically crop accessory thumbnails
    if (item.id.startsWith("accessory")) {
      const original = new Image();

      original.onload = () => {
        image.src = cropAccessoryThumbnail(original);
      };

      original.onerror = () => {
        image.src = item.image;
      };

      original.src = item.image;
    } else {
      image.src = item.image;
    }

    const info = document.createElement("div");
    info.className = "clothing-item-info";

    const name = document.createElement("strong");
    name.textContent = item.name;

    const price = document.createElement("p");
    price.textContent = owned ? "Owned" : `${item.price} Cheese`;

    const button = document.createElement("button");
    button.textContent = owned ? "Sell" : "Try On";

    button.disabled = false;
    button.onclick = () => {
      window.caneSellItem = null;
      window.tryOnItem = null;
      window.tryOnOutfit = null;
      window.tryOnAccessory = null;
      window.canePurchaseMessage = null;

      const isOwned = item.id.startsWith("accessory")
        ? ownedAccessories.includes(item.id)
        : ownedClothes.includes(item.id);

      if (isOwned) {
        const refund = Math.floor(item.price * 0.5);

        // Prepare Cane's selling offer
        window.caneSellItem = {
          id: item.id,
          name: item.name,
          price: item.price,
          refund: refund,
        };

        window.canePurchaseMessage = `🐭 Cane: Would you like to sell that for ${refund} Cheese?`;

        // Open Cane's existing speech bubble
        const rect = canvas.getBoundingClientRect();

        canvas.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            clientX: rect.left + (800 / 1000) * rect.width,
            clientY: rect.top + (350 / 600) * rect.height,
          }),
        );

        return;
      }

      // Temporarily preview the selected shop item
      if (item.id.startsWith("accessory")) {
        window.tryOnAccessory = item.id;
        window.tryOnOutfit = null;
      } else {
        window.tryOnOutfit = item.id;
        window.tryOnAccessory = null;
      }
      window.tryOnItem = {
        id: item.id,
        name: item.name,
        price: item.price,
      };
      // Prepare Cane's purchase offer
      window.canePurchaseMessage = `🐭 Cane: Splendid Darling! Would you like to buy it for ${item.price} Cheese?`;
      // Automatically open Cane's dialogue
      const npcClickX = 800;
      const npcClickY = 350;

      canvas.dispatchEvent(
        new MouseEvent("click", {
          bubbles: true,
          clientX:
            canvas.getBoundingClientRect().left +
            (npcClickX / 1000) * canvas.getBoundingClientRect().width,
          clientY:
            canvas.getBoundingClientRect().top +
            (npcClickY / 600) * canvas.getBoundingClientRect().height,
        }),
      );
      console.log(`Trying on ${item.name} for ${item.price} Cheese`);
    };

    info.append(name, price);
    card.append(image, info, button);
    container.appendChild(card);
  });
  // Preserve the catalog grid on partially filled pages
  for (let i = pageItems.length; i < clothingItemsPerPage; i++) {
    const emptySlot = document.createElement("div");
    emptySlot.className = "clothing-item";
    emptySlot.style.visibility = "hidden";
    container.appendChild(emptySlot);
  }
}

// Shopping District building entrances
const shopEntrances = [
  {
    id: "cafe",
    name: "Cheese Café",
    x: 79,
    y: 352,
    width: 156,
    height: 111,
  },
  {
    id: "furniture",
    name: "Whiskers",
    x: 529,
    y: 339,
    width: 64,
    height: 129,
  },
  {
    id: "clothing",
    name: "Cane's Threads",
    x: 683,
    y: 332,
    width: 71,
    height: 121,
  },
];

let nearbyShop = null;

// Detect whether the player is at a shop entrance
function checkShopEntrance() {
  if (!me || area !== "town" || currentShop === "clothing") {
    nearbyShop = null;
    return;
  }

  const shop = shopEntrances.find((entrance) => {
    return (
      me.x >= entrance.x &&
      me.x <= entrance.x + entrance.width &&
      me.y >= entrance.y &&
      me.y <= entrance.y + entrance.height
    );
  });

  // Only trigger when entering a new doorway
  if (shop && nearbyShop !== shop.id) {
    nearbyShop = shop.id;

    console.log(`You are at ${shop.name}!`);

    if (shop.id === "clothing") {
      keys.clear();
      target = null;

      // Switch to Cane's Threads
      currentShop = "clothing";
      document.body.classList.add("in-clothing-shop");

      Promise.all([
        syncCheeseBalance(),
        syncOwnedClothes(),
        syncOwnedAccessories(),
      ]).then(([balanceLoaded, wardrobeLoaded, accessoriesLoaded]) => {
        if (currentShop !== "clothing") return;

        const token = sessionStorage.getItem("cheeseAccountToken");

        if (
          token &&
          (!balanceLoaded || !wardrobeLoaded || !accessoriesLoaded)
        ) {
          console.error("Unable to synchronize shop data.");
          return;
        }

        renderClothingCatalog();
      });
      const exitButton = document.getElementById("exitShop");

      if (exitButton) {
        exitButton.hidden = false;
      } else {
        console.error("Exit Shop button not found in HTML");
      }
    }
  }

  // Reset when leaving a doorway
  if (!shop) {
    nearbyShop = null;
  }
}

// Load all available outfits
const outfitImages = {};

const availableOutfits = [
  "outfit1",
  "outfit2",
  "outfit3",
  "outfit4",
  "outfit5",
  "outfit6",
  "outfit7",
  "outfit8",
  "outfit9",
];

availableOutfits.forEach((outfit) => {
  const image = new Image();
  image.src = `/assets/clothing/${outfit}.png`;
  outfitImages[outfit] = image;
});

// Custom face artwork
const faceImages = {};

const availableFaces = ["face1", "face2", "face3", "face4"];

// Load all available faces
availableFaces.forEach((face) => {
  const img = new Image();
  img.src = `/assets/characters/faces/${face}.png`;
  faceImages[face] = img;
});
// Custom accessory artwork
const accessoryImages = {};

const availableAccessories = [
  "accessory1",
  "accessory2",
  "accessory3",
  "accessory4",
  "accessory5",
  "accessory6",
  "accessory7",
  "accessory8",
];

// Load all available accessories
availableAccessories.forEach((accessory) => {
  const img = new Image();
  img.src = `/assets/characters/accessories/${accessory}.png`;
  accessoryImages[accessory] = img;
});
// Canvas used for fur recoloring
const furCanvas = document.createElement("canvas");
const furCtx = furCanvas.getContext("2d");

// Recolor the base character directly
function getColoredFur(color) {
  if (!characterImage.complete || !characterImage.naturalWidth) {
    return null;
  }

  furCanvas.width = characterImage.naturalWidth;
  furCanvas.height = characterImage.naturalHeight;

  // Draw the original grayscale character
  furCtx.drawImage(characterImage, 0, 0);

  // Apply color while preserving shading
  furCtx.globalCompositeOperation = "multiply";
  furCtx.fillStyle = color || "#ffffff";
  furCtx.fillRect(0, 0, furCanvas.width, furCanvas.height);

  // Restore original transparency
  furCtx.globalCompositeOperation = "destination-in";
  furCtx.drawImage(characterImage, 0, 0);

  furCtx.globalCompositeOperation = "source-over";

  return furCanvas;
}

const $ = (id) => document.getElementById(id),
  canvas = $("world"),
  ctx = canvas.getContext("2d");
let session = null,
  players = [],
  me = null,
  keys = new Set(),
  target = null,
  lastSend = 0,
  stream;
// Spacebar jumping animation
let serverTimeOffset = 0;
const jumpDuration = 650; // Jump duration in milliseconds
const jumpHeight = 45; // Maximum jump height

function startJump() {
  if (!session || currentShop === "clothing") return;

  api("/jump", {}).catch((error) => {
    console.error("Jump request failed:", error);
  });
}
// Public areas — Rat Society
const publicAreas = {
  town: {
    name: "Shopping District",
    spawn: { x: 500, y: 520 },
    entrances: [
      {
        destination: "beach",
        x: 25,
        y: 555,
        width: 120,
        height: 45,
      },
      {
        destination: "park",
        x: 855,
        y: 555,
        width: 120,
        height: 45,
      },
    ],
  },

  beach: {
    name: "Beach",
    background: "/assets/maps/beach.png",
    spawn: { x: 500, y: 450 },
    collisions: [
      {
        points: [
          { x: 1, y: 61 },
          { x: 176, y: 59 },
          { x: 122, y: 113 },
          { x: 95, y: 178 },
          { x: 87, y: 236 },
          { x: 107, y: 246 },
          { x: 199, y: 262 },
          { x: 339, y: 269 },
          { x: 324, y: 235 },
          { x: 354, y: 184 },
          { x: 379, y: 211 },
          { x: 404, y: 216 },
          { x: 396, y: 261 },
          { x: 436, y: 248 },
          { x: 454, y: 233 },
          { x: 442, y: 160 },
          { x: 404, y: 94 },
          { x: 359, y: 60 },
          { x: 757, y: 87 },
          { x: 768, y: 76 },
          { x: 942, y: 96 },
          { x: 954, y: 110 },
          { x: 998, y: 118 },
          { x: 998, y: 27 },
          { x: 2, y: 1 },
        ],
      },
    ],
    entrances: [
      {
        destination: "town",
        x: 790,
        y: 85,
        width: 160,
        height: 55,
      },
    ],
  },

  park: {
    name: "Park",
    background: "/assets/maps/park.png",
    spawn: { x: 500, y: 450 },
        collisions: [
      {
        points: [
          { x: -1, y: 120 },
          { x: 46, y: 110 },
          { x: 57, y: 96 },
          { x: 231, y: 78 },
          { x: 242, y: 86 },
          { x: 578, y: 63 },
          { x: 996, y: 63 },
          { x: 995, y: 1 },
          { x: 4, y: 3 },
        ],
      },
    ],
    entrances: [
      {
        destination: "town",
        x: 65,
        y: 85,
        width: 160,
        height: 55,
      },
    ],
  },
};
// Automatically load public area backgrounds
const publicAreaImages = {};

for (const [id, config] of Object.entries(publicAreas)) {
  if (!config.background) continue;

  const image = new Image();
  image.src = config.background;
  publicAreaImages[id] = image;
}
let area = "town",
  editing = false,
  selected = "🛋️";
const furniture = [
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
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem("cheeseProfile") || "{}");
} catch {}
let layout = saved.home || { wall: "#e8c9a7", floor: "#b88c64", items: [] };
function persist() {
  try {
    localStorage.setItem("cheeseProfile", JSON.stringify(saved));
  } catch {}
}
const q = new URLSearchParams(location.search);

/* Automatically open Login after a password reset */
if (q.get("showLogin") === "1") {
  $("loginAccount").click();

  // Remove the parameter without reloading the page
  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete("showLogin");

  window.history.replaceState(
    null,
    "",
    cleanUrl.pathname + cleanUrl.search + cleanUrl.hash,
  );
}

/* Open the password reset form when arriving from an email link */
const passwordResetToken = q.get("resetToken");

/* Remove the reset token from the address bar immediately */
if (passwordResetToken) {
  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete("resetToken");

  window.history.replaceState(
    null,
    "",
    cleanUrl.pathname + cleanUrl.search + cleanUrl.hash,
  );
}

if (passwordResetToken) {
  // Hide the normal Welcome and account screens
  $("welcomeContent").hidden = true;
  $("accountForm").hidden = true;
  $("passwordRecoveryForm").hidden = true;

  // Show the Create New Password screen
  $("newPasswordForm").hidden = false;
}

/* Toggle visibility for each password reset field */
function setupPasswordToggle(buttonId, inputId) {
  const button = $(buttonId);
  const input = $(inputId);

  button.onclick = () => {
    const isVisible = input.type === "text";

    input.type = isVisible ? "password" : "text";
    button.textContent = isVisible ? "👁" : "🙈";
    button.title = isVisible ? "Show password" : "Hide password";
    button.setAttribute(
      "aria-label",
      isVisible ? "Show password" : "Hide password",
    );
  };
}

setupPasswordToggle("toggleNewPassword", "newPassword");
setupPasswordToggle("toggleConfirmPassword", "confirmNewPassword");

/* Submit a new password using a recovery token */
$("saveNewPassword").onclick = async () => {
  const password = $("newPassword").value;
  const confirmation = $("confirmNewPassword").value;
  const message = $("newPasswordMessage");
  const button = $("saveNewPassword");

  message.hidden = false;
  message.textContent = "";

  if (
    password.length < 8 ||
    password.length > 128 ||
    !/[A-Z]/.test(password) ||
    !/[^a-zA-Z0-9\s]/.test(password)
  ) {
    message.textContent =
      "Password must be 8–128 characters and include at least one uppercase letter and one special character.";
    return;
  }

  if (password !== confirmation) {
    message.textContent = "Passwords do not match.";
    return;
  }

  if (!passwordResetToken) {
    message.textContent = "Missing password reset link.";
    return;
  }

  button.disabled = true;

  try {
    await api("/account/reset-password", {
      token: passwordResetToken,
      password,
    });

    $("newPassword").value = "";
    $("confirmNewPassword").value = "";

    // Remove the reset token from the address bar
    history.replaceState(null, "", location.pathname);

    message.textContent = "Password updated successfully! You can now log in.";

    button.textContent = "Back to Login";

    button.onclick = () => {
      window.location.href = window.location.origin + "/?showLogin=1";
    };
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
};

$("room").value = q.get("room") || "PLAZA";
$("name").value = saved.name || "Guest";
$("color").value = saved.color || "#ffffff";
async function api(path, data = {}) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...session, ...data }),
  });
  const out = await res.json();
  if (!res.ok) {
    const error = new Error(out.error);
    error.status = res.status;
    error.rememberedLoginExpired = out.rememberedLoginExpired === true;
    throw error;
  }
  return out;
}

/* Verify and restore the saved Cheese Plaza account */
const savedAccountToken = sessionStorage.getItem("cheeseAccountToken");

if (savedAccountToken) {
  // Keep account controls unavailable until verification finishes
  $("loginAccount").hidden = true;
  $("registerAccount").hidden = true;
  $("logoutAccount").hidden = true;
  $("enter").disabled = true;

  api("/account/session", { token: savedAccountToken })
    .then(async (result) => {
      if (!result.authenticated) {
        throw new Error("Session expired");
      }
      await Promise.all([
        syncCheeseBalance(),
        syncOwnedClothes(),
        syncOwnedAccessories(),
      ]);
      // Restore the verified account
      $("name").value = result.username;
      // Restore the account's saved fur color
      saved.color = result.fur_color || "#ffffff";
      $("fur").value = saved.color;
      $("color").value = saved.color;
      $("enter").textContent = "Enter Plaza";

      $("logoutAccount").hidden = false;
    })
    .catch(() => {
      // Remove invalid or expired sessions
      sessionStorage.removeItem("cheeseAccountToken");
      coins = 0;
      ownedClothes = [];
      ownedAccessories = [];

      $("loginAccount").hidden = false;
      $("registerAccount").hidden = false;
      $("logoutAccount").hidden = true;

      $("enter").textContent = "Enter plaza as Guest";
    })
    .finally(() => {
      $("enter").disabled = false;
    });
}

/* Securely log out of Cheese Plaza */
$("logoutAccount").onclick = async () => {
  const token = sessionStorage.getItem("cheeseAccountToken");

  // Disconnect the active character from the multiplayer room
  if (session) {
    try {
      await api("/leave");

      if (stream) {
        stream.close();
        stream = null;
      }

      session = null;
      players = [];
      me = null;

      $("join").style.display = "";
      $("status").textContent = "Not connected";
    } catch (error) {
      console.error("Failed to leave room during logout:", error);
      $("error").textContent = "Unable to disconnect from the room.";
      return;
    }
  }

  // Clear the account locally
  sessionStorage.removeItem("cheeseAccountToken");
  coins = 0;
  ownedClothes = [];
  ownedAccessories = [];

  // Restore Guest options
  $("loginAccount").hidden = false;
  $("registerAccount").hidden = false;
  $("logoutAccount").hidden = true;

  $("name").value = "Guest";
  $("enter").textContent = "Enter plaza as Guest";
  $("error").textContent = "You have logged out.";

  // Invalidate the old session on the server
  if (token) {
    try {
      await api("/account/logout", { token });
    } catch (error) {
      console.error("Server logout failed:", error);
      $("error").textContent =
        "Logged out locally, but the server session could not be ended.";
    }
  }
};

/* Request a Rat Society password reset email */
$("sendResetLink").onclick = async () => {
  const email = $("recoveryEmail").value.trim();
  const message = $("recoveryMessage");
  const button = $("sendResetLink");

  message.hidden = false;
  message.textContent = "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    message.textContent = "Please enter a valid email address.";
    return;
  }

  button.disabled = true;

  try {
    const result = await api("/account/forgot-password", {
      email,
    });

    message.textContent = result.message;
  } catch (error) {
    message.textContent =
      "Unable to process your request. Please try again later.";
  } finally {
    button.disabled = false;
  }
};
/* Resend Rat Society email verification */
$("resendVerificationButton").onclick = async () => {
  const email = prompt(
    "🐭🧀 Enter the email address for your Rat Society account:",
  )?.trim();
  const message = $("accountError");
  if (email === undefined) return;
  const button = $("resendVerificationButton");

  if (!email) {
    message.textContent = "Please enter your email address first.";
    message.hidden = false;
    return;
  }

  button.disabled = true;

  try {
    const result = await api("/account/resend-verification", {
      email,
    });

    message.textContent = result.message;
    message.classList.add("success");
    message.hidden = false;
  } catch (error) {
    message.textContent =
      error.message || "Unable to resend verification email.";
    message.hidden = false;
  } finally {
    button.disabled = false;
  }
};
/* Open the password recovery window */
$("forgotPasswordButton").onclick = () => {
  $("accountForm").hidden = true;
  $("passwordRecoveryForm").hidden = false;

  $("recoveryEmail").value = "";
  $("recoveryMessage").textContent = "";
  $("recoveryMessage").hidden = true;

  $("recoveryEmail").focus();
};

/* Return to the Login window */
$("cancelRecovery").onclick = () => {
  $("passwordRecoveryForm").hidden = true;
  $("loginAccount").click();
};
// Display remembered accounts in the login window
function renderRememberedAccounts() {
  const list = $("rememberedAccountsList");
  const section = $("rememberedAccountsSection");

  let accounts = [];

  try {
    accounts = JSON.parse(
      localStorage.getItem("ratRememberedAccounts") || "[]",
    );

    if (!Array.isArray(accounts)) accounts = [];
  } catch {
    accounts = [];
  }

  list.replaceChildren();

  for (const account of accounts) {
    if (!account || !account.id || !account.username) continue;

    const button = document.createElement("button");

    button.type = "button";
    button.className = "rememberedAccountButton";
    button.textContent = account.username;
    button.dataset.accountId = account.id;
    button.onclick = () => loginRememberedAccount(account.id);

    const row = document.createElement("div");
    row.className = "rememberedAccountRow";

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "removeRememberedAccount";
    removeButton.textContent = "×";
    removeButton.title = "Forget this account";
    removeButton.setAttribute("aria-label", "Forget " + account.username);
    removeButton.onclick = async () => {
      removeButton.disabled = true;

      try {
        await api("/account/forget-remembered", {
          accountId: account.id,
        });

        const updatedAccounts = accounts.filter(
          (saved) => saved.id !== account.id,
        );

        localStorage.setItem(
          "ratRememberedAccounts",
          JSON.stringify(updatedAccounts),
        );

        renderRememberedAccounts();
      } catch (error) {
        $("accountError").textContent = error.message;
        $("accountError").hidden = false;
      } finally {
        removeButton.disabled = false;
      }
    };

    row.appendChild(button);
    row.appendChild(removeButton);
    list.appendChild(row);
  }

  section.hidden = list.children.length === 0;
}
// Log in using a remembered account
async function loginRememberedAccount(accountId) {
  const submitButton = $("accountSubmit");

  if (submitButton.disabled) return;

  submitButton.disabled = true;
  const message = $("accountError");
  message.classList.remove("success");
  message.hidden = true;

  try {
    const wasPlayingAsGuest = Boolean(session);

    const result = await api("/account/remembered-login", {
      accountId,
    });

    if (session) {
      await api("/leave");

      if (stream) {
        stream.close();
        stream = null;
      }

      session = null;
      players = [];
      me = null;
    }

    await completeAccountLogin(result, wasPlayingAsGuest);
  } catch (error) {
    if (error.rememberedLoginExpired) {
      const accounts = JSON.parse(
        localStorage.getItem("ratRememberedAccounts") || "[]",
      );

      const account = accounts.find((saved) => saved.id === accountId);

      if (account) {
        $("accountUsername").value = account.username;
        $("accountPassword").value = "";
        $("accountPassword").focus();
      }
    }

    message.textContent = error.message;
    message.hidden = false;
  } finally {
    submitButton.disabled = false;
  }
}
// Complete login for both regular and remembered accounts
async function completeAccountLogin(result, wasPlayingAsGuest) {
  sessionStorage.setItem("cheeseAccountToken", result.token);

  coins = 0;
  ownedClothes = [];
  ownedAccessories = [];

  await Promise.all([
    syncCheeseBalance(),
    syncOwnedClothes(),
    syncOwnedAccessories(),
  ]);

  $("loginAccount").hidden = true;
  $("registerAccount").hidden = true;
  $("logoutAccount").hidden = false;

  $("name").value = result.account.username;
  // Load the account's saved fur color
  saved.color = result.account.fur_color || "#ffffff";
  $("fur").value = saved.color;
  $("color").value = saved.color;
  $("enter").textContent = "Enter Plaza";

  $("accountPassword").value = "";
  $("accountForm").hidden = true;
  $("welcomeContent").hidden = false;

  if (wasPlayingAsGuest) {
    await $("enter").onclick();
  }

  $("accountError").textContent = "";
  $("accountError").hidden = true;
}
/* Open the Cheese Plaza login form */
$("loginAccount").onclick = () => {
  $("accountEmailSection").hidden = true;
  $("resendVerificationButton").hidden = true;
  $("accountError").textContent = "";
  $("accountError").hidden = true;
  $("welcomeContent").hidden = true;
  $("accountForm").hidden = false;
  $("accountFormTitle").textContent = "Login";
  $("rememberMeSection").hidden = false;
  $("rememberMe").checked = false;
  renderRememberedAccounts();
  $("forgotPasswordButton").hidden = false;
  $("accountSubmit").textContent = "Login";

  $("accountUsername").value = "";
  $("accountPassword").value = "";
  $("accountPassword").type = "password";
  $("togglePassword").textContent = "👁";
  $("togglePassword").title = "Show password";
  $("togglePassword").setAttribute("aria-label", "Show password");
  $("accountPassword").autocomplete = "current-password";
  $("accountPassword").placeholder = "";

  $("error").textContent = "";
  $("accountUsername").focus();
};

/* Close the account form */
$("accountCancel").onclick = () => {
  $("accountError").textContent = "";
  $("accountError").hidden = true;
  $("welcomeContent").hidden = false;
  $("accountForm").hidden = true;
  $("accountPassword").value = "";
  $("error").textContent = "";
};

/* Toggle password visibility using the eye icon */
$("togglePassword").onclick = () => {
  const passwordInput = $("accountPassword");
  const isVisible = passwordInput.type === "text";

  passwordInput.type = isVisible ? "password" : "text";

  $("togglePassword").textContent = isVisible ? "👁" : "🙈";
  $("togglePassword").title = isVisible ? "Show password" : "Hide password";

  $("togglePassword").setAttribute(
    "aria-label",
    isVisible ? "Show password" : "Hide password",
  );
};

/* Press Enter to submit Login or Register */
["accountUsername", "accountPassword"].forEach((id) => {
  $(id).addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      $("accountSubmit").click();
    }
  });
});

/* Submit Cheese Plaza login or registration */
$("accountSubmit").onclick = async () => {
  if ($("accountSubmit").disabled) return;
  // Reset notification styling before each login or registration attempt
  $("accountError").classList.remove("success");
  const username = $("accountUsername").value.trim();
  const password = $("accountPassword").value;
  const isRegistering = $("accountFormTitle").textContent === "Register";

  const email = $("accountEmail").value.trim().toLowerCase();

  const wasPlayingAsGuest = Boolean(session);
  $("accountError").hidden = false;
  $("accountError").textContent = "";

  if (!username || !password) {
    $("accountError").textContent = "Please enter your username and password.";
    return;
  }

  if (isRegistering) {
    // Validate the registration email
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      $("accountError").textContent = "Please enter a valid email address.";
      $("accountError").hidden = false;
      return;
    }

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
      $("accountError").textContent =
        "Username must be 3–20 letters, numbers, or underscores.";
      return;
    }

    if (
      password.length < 8 ||
      password.length > 128 ||
      !/[A-Z]/.test(password) ||
      !/[^a-zA-Z0-9\s]/.test(password)
    ) {
      $("accountError").textContent =
        "Password must be 8–128 characters and include at least one uppercase letter and one special character.";
      $("accountError").hidden = false;
      return;
    }
  }

  const submitButton = $("accountSubmit");
  submitButton.disabled = true;

  try {
    if (isRegistering) {
      const registrationResult = await api("/account/register", {
        username,
        email,
        password,
      });

      $("accountError").textContent =
        registrationResult.message ||
        "Account created! Please check your email to verify your account.";
      $("accountError").classList.add("success");
      $("accountError").hidden = false;

      return;
    }

    // Log in after registration, or log in an existing account
    const result = await api("/account/login", {
      username,
      password,
      rememberMe: $("rememberMe").checked,
    });

    // Disconnect the Guest character before switching accounts
    if (session) {
      await api("/leave");

      if (stream) {
        stream.close();
        stream = null;
      }

      session = null;
      players = [];
      me = null;
    }
    // Save remembered account details on this browser
    if ($("rememberMe").checked) {
      const rememberedAccounts = JSON.parse(
        localStorage.getItem("ratRememberedAccounts") || "[]",
      );

      const updatedAccounts = rememberedAccounts.filter(
        (account) => account.id !== result.account.id,
      );

      updatedAccounts.push({
        id: result.account.id,
        username: result.account.username,
      });

      localStorage.setItem(
        "ratRememberedAccounts",
        JSON.stringify(updatedAccounts),
      );
    }
    await completeAccountLogin(result, wasPlayingAsGuest);
  } catch (error) {
    $("accountError").textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
};

/* Open the Cheese Plaza registration form */
$("registerAccount").onclick = () => {
  $("forgotPasswordButton").hidden = true;
  $("accountEmailSection").hidden = false;
  $("resendVerificationButton").hidden = false;
  $("accountError").textContent = "";
  $("accountError").hidden = true;
  $("welcomeContent").hidden = true;
  $("accountForm").hidden = false;
  $("accountFormTitle").textContent = "Register";
  $("rememberMeSection").hidden = true;
  $("rememberedAccountsSection").hidden = true;
  $("rememberMe").checked = false;
  $("accountSubmit").textContent = "Create Account";

  $("accountUsername").value = "";
  $("accountPassword").value = "";

  $("accountPassword").type = "password";
  $("togglePassword").textContent = "👁";
  $("togglePassword").title = "Show password";
  $("togglePassword").setAttribute("aria-label", "Show password");

  $("accountPassword").placeholder = "8+ characters, A-Z, special character";
  $("error").textContent = "";
  $("accountUsername").focus();
};

/* Restore the selected Cheese Plaza room */
const selectedRoom = sessionStorage.getItem("cheeseSelectedRoom");

if (selectedRoom) {
  $("room").value = selectedRoom;
}

$("enter").onclick = async () => {
  try {
    session = await api("/join", {
      name: $("name").value,
      room: $("room").value,
      color: $("color").value,
      hat: saved.hat,
      face: saved.face || "face1",
      shirt: saved.shirt,
      home: layout,

      // Link verified accounts to their multiplayer character
      accountToken: sessionStorage.getItem("cheeseAccountToken") || null,
    });

    // Restore saved biography when joining Cheese Plaza
    const savedBiography = localStorage.getItem("cheeseProfileBio") || "";

    if (savedBiography.trim()) {
      api("/bio", {
        bio: savedBiography.trim(),
      }).catch((error) => {
        console.error("Failed to restore biography:", error);
      });
    }
    saved.name = $("name").value;
    saved.color = $("color").value;
    persist();
    $("join").style.display = "none";
    $("roomLabel").textContent = "Room: " + session.room;
    stream = new EventSource("/events?" + new URLSearchParams(session));
    stream.onopen = () => {
      $("status").textContent = "● Connected";
    };
    stream.onerror = () => {
      $("status").textContent = "Reconnecting…";
    };
    stream.onmessage = (e) => {
      const d = JSON.parse(e.data);
      if (Number.isFinite(d.serverTime)) {
        serverTimeOffset = d.serverTime - Date.now();
      }
      players = d.players;
      // Update the live room player list
      const roomPlayerList = $("roomPlayerList");

      const playerListSignature = JSON.stringify(
        players.map((p) => [p.id, p.name, p.id === session.id]),
      );

      if (roomPlayerList.dataset.signature !== playerListSignature) {
        roomPlayerList.dataset.signature = playerListSignature;
        roomPlayerList.replaceChildren();

        for (const player of players) {
          const button = document.createElement("button");

          button.className = "roomPlayerButton";
          button.type = "button";
          button.textContent =
            player.name + (player.id === session.id ? " (You)" : "");
          button.onclick = () => {
            $("playerListPanel").hidden = true;

            if (player.id === session.id) {
              $("dress").click();
            } else {
              const selectedPlayer = players.find((p) => p.id === player.id);

              if (selectedPlayer) {
                openPlayerProfile(selectedPlayer);
              }
            }
          };
          roomPlayerList.appendChild(button);
        }
      }
      const p = players.find((p) => p.id === session.id);
      if (!me && p) me = { ...p };
      if (me && p) {
        me.jumpStartTime = p.jumpStartTime || 0;

        // Synchronize the player's appearance
        me.color = p.color;
        me.shirt = p.shirt;
        me.face = p.face;
        me.hat = p.hat;
      }
      if (!p) {
        stream.close();
        location.reload();
        return;
      }
      $("count").textContent = players.length;
      const list = $("players");
      list.replaceChildren();
      for (const p of players) {
        const el = document.createElement("div");
        el.textContent = "● " + p.name + (p.id === session.id ? " (you)" : "");
        el.style.color = p.color;
        if (p.id !== session.id) {
          const visit = document.createElement("button");
          visit.textContent = "Visit home";
          visit.onclick = () => go(p.id);
          el.append(" ", visit);
        }
        list.append(el);
      }
      const chat = $("chat");
      const sig = JSON.stringify(d.chat);
      if (chat.dataset.sig !== sig) {
        chat.dataset.sig = sig;
        chat.replaceChildren();
        for (const m of d.chat) {
          const el = document.createElement("p"),
            b = document.createElement("b");
          b.textContent = m.name + ": ";
          el.append(b, document.createTextNode(m.text));
          chat.append(el);
        }
        chat.scrollTop = chat.scrollHeight;
      }
    };
  } catch (e) {
    $("error").textContent = e.message;
  }
};
$("invite").onclick = async () => {
  if (!session) return;
  const url = new URL(location.href);
  url.searchParams.set("room", session.room);
  try {
    await navigator.clipboard.writeText(url.href);
    $("invite").textContent = "Link copied!";
  } catch {
    prompt("Copy this invite link:", url.href);
  }
};
$("chatForm").onsubmit = (e) => {
  e.preventDefault();
  const text = $("message").value.trim();
  if (text && session) {
    api("/chat", { text }).catch(() => {});
    $("message").value = "";
  }
};
for (const emote of ["👋", "❤️", "😂", "🎉", "🧀"]) {
  const b = document.createElement("button");
  b.textContent = emote;
  b.onclick = () => session && api("/emote", { emote }).catch(() => {});
  $("emotes").append(b);
}
window.addEventListener("keydown", (e) => {
  if (
    editing ||
    $("closet").open ||
    $("publicProfile").open ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)
  )
    return;
  const k = e.key.toLowerCase();
  if (
    [
      "w",
      "a",
      "s",
      "d",
      "arrowup",
      "arrowdown",
      "arrowleft",
      "arrowright",
      " ", // Spacebar — Jump
    ].includes(k)
  ) {
    e.preventDefault();
    keys.add(k);
    // Trigger a jump when Spacebar is pressed
    if (k === " " && !e.repeat) {
      startJump();
    }
    target = null;
  }
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener("blur", () => keys.clear());
canvas.onclick = (e) => {
  const r = canvas.getBoundingClientRect();

  let x = ((e.clientX - r.left) * 1000) / r.width;
  let y = ((e.clientY - r.top) * 600) / r.height;

  // Convert screen coordinates to town coordinates when zoomed
  if (Object.hasOwn(publicAreas, area) && currentShop !== "clothing") {
    const viewWidth = 1000 / cameraZoom;
    const viewHeight = 600 / cameraZoom;

    const cameraX = Math.max(
      0,
      Math.min(1000 - viewWidth, (me?.x ?? 500) - viewWidth / 2),
    );

    const cameraY = Math.max(
      0,
      Math.min(600 - viewHeight, (me?.y ?? 300) - viewHeight / 2),
    );

    x = cameraX + x / cameraZoom;
    y = cameraY + y / cameraZoom;
  }
  // Remove a collision wall by clicking on it
if (
  collisionEditorAllowed &&
  collisionRemoveMode &&
  Object.hasOwn(publicAreas, area) &&
  !currentShop
) {
  const collisions =
    area === "town"
      ? townCollisions
      : publicAreas[area]?.collisions || [];

  const index = collisions.findLastIndex((zone) => {
    if (Array.isArray(zone.points)) {
      return isInsidePolygon(x, y, zone.points);
    }

    return (
      x >= zone.x &&
      x <= zone.x + zone.width &&
      y >= zone.y &&
      y <= zone.y + zone.height
    );
  });

  if (index !== -1) {
    collisions.splice(index, 1);
    saveCollisionWalls();
    $("collisionStatus").textContent = "Wall removed!";
  } else {
    $("collisionStatus").textContent = "No wall found here";
  }

  keys.clear();
  target = null;
  return;
}
  // Place collision polygon points
  if (collisionEditorAllowed && collisionEditorActive) {
    collisionDraftPoints.push({
      x: Math.round(x),
      y: Math.round(y),
    });

    $("collisionStatus").textContent =
      `Points: ${collisionDraftPoints.length}`;

    keys.clear();
    target = null;
    return;
  }
  // Cane's Threads shopkeeper interaction
  if (currentShop === "clothing") {
    // Pink shopkeeper on the right side of the shop
    if (x >= 700 && x <= 950 && y >= 100 && y <= 570) {
      const dialogue = document.createElement("div");

      // Close the conversation after the third message

      if (window.canePurchaseMessage) {
        // Show Cane's purchase offer instead of regular dialogue
        dialogue.textContent = window.canePurchaseMessage;
      } else {
        // Regular NPC conversation
        if (caneDialogueIndex >= caneDialogue.length) {
          document.querySelector("#gameCanvasWrapper .npc-dialogue")?.remove();
          caneDialogueIndex = 0;
          return;
        }

        dialogue.textContent = "🐭 Cane: " + caneDialogue[caneDialogueIndex];

        caneDialogueIndex++;
      }

      Object.assign(dialogue.style, {
        position: "absolute",

        // Under Cane's face, on the right side

        top: "60%",
        left: "80.5%",
        transform: "none",

        // Responsive dimensions
        width: "19%",
        maxWidth: "none",

        boxSizing: "border-box",
        padding: "clamp(5px, 1.2vw, 12px)",

        // Responsive text
        fontSize: "clamp(8px, 1.7cqw, 24px)",
        lineHeight: "1.3",
        whiteSpace: "normal",
        overflowWrap: "anywhere",
        overflow: "visible",

        // Cheese Plaza theme
        background: "rgba(255, 250, 241, 0.65)",
        color: "#76533a",
        textShadow:
          "0 1px 2px rgba(255, 255, 255, 0.95), 0 0 5px rgba(255, 255, 255, 0.8)",
        border: "2px solid #d7a36f",
        borderRadius: "12px",
        fontWeight: "bold",
        textAlign: "center",
        zIndex: "100",
      });
      let tail = dialogue.querySelector(".npc-dialogue-tail");

      if (!tail) {
        tail = document.createElement("div");
        tail.className = "npc-dialogue-tail";
        dialogue.appendChild(tail);
      }
      const dialogueTail = document.createElement("div");
      dialogue.appendChild(dialogueTail);
      Object.assign(dialogueTail.style, {
        position: "absolute",
        left: "50%",
        top: "-9px",
        transform: "translateX(-50%) rotate(-45deg)",
        width: "16px",
        height: "16px",
        background: "rgba(255, 250, 241, 0.85)",
        borderTop: "2px solid #d7a36f",
        borderRight: "2px solid #d7a36f",
        zIndex: "101",
      });

      const shopWrapper = document.getElementById("gameCanvasWrapper");
      shopWrapper.style.position = "relative";
      shopWrapper.style.containerType = "inline-size";

      shopWrapper.querySelector(".npc-dialogue")?.remove();
      dialogue.className = "npc-dialogue";
      shopWrapper.appendChild(dialogue);
      // Move purchase dialogue higher to fit inside the dressing room
      if (
        window.canePurchaseMessage &&
        (window.tryOnItem || window.caneSellItem)
      ) {
        dialogue.style.top = "51%";
      }

      if (
        window.canePurchaseMessage &&
        (window.tryOnItem || window.caneSellItem)
      ) {
        const choices = document.createElement("div");

        Object.assign(choices.style, {
          display: "flex",
          flexDirection: "column",
          alignItems: "stretch",
          gap: "5px",
          marginTop: "8px",
          width: "100%",
        });

        const buyButton = document.createElement("button");
        buyButton.textContent = window.caneSellItem ? "Sell" : "Buy";

        buyButton.onclick = async (event) => {
          event.stopPropagation();

          // Handle selling an owned outfit
          if (window.caneSellItem) {
            const item = window.caneSellItem;

            // Prevent selling an item that is not owned
            if (item.id.startsWith("accessory")) {
              if (!ownedAccessories.includes(item.id)) return;
            } else {
              if (!ownedClothes.includes(item.id)) return;
            }

            // Sell the outfit through the server
            const token = sessionStorage.getItem("cheeseAccountToken");

            if (!token) {
              dialogue.firstChild.textContent =
                "🐭 Cane: Please log in to sell outfits.";
              return;
            }

            buyButton.disabled = true;

            try {
              const isAccessorySale = item.id.startsWith("accessory");

              const result = await api(
                isAccessorySale
                  ? "/account/sell-accessory"
                  : "/account/sell-outfit",
                {
                  token,
                  ...(isAccessorySale
                    ? { accessoryId: item.id }
                    : { outfitId: item.id }),
                },
              );

              if (!result.success) {
                throw new Error(result.error || "Sale failed.");
              }

              coins = Number(result.cheese_balance);

              // Remove the sold item from the correct inventory
              if (isAccessorySale) {
                ownedAccessories = ownedAccessories.filter(
                  (id) => id !== result.accessoryId,
                );
              } else {
                ownedClothes = ownedClothes.filter(
                  (id) => id !== result.outfitId,
                );
              }
            } catch (error) {
              dialogue.firstChild.textContent = `🐭 Cane: ${error.message}`;
              return;
            } finally {
              buyButton.disabled = false;
            }
            // Unequip the accessory if currently wearing it
            if (saved.hat === item.id) {
              saved.hat = "none";

              if (me) {
                me.hat = "none";
              }

              persist();
            }

            window.tryOnAccessory = null;
            // Unequip the outfit if currently wearing it
            if (saved.shirt === item.id) {
              saved.shirt = "none";
              persist();

              if (session) {
                api("/style", {
                  color: saved.color,
                  shirt: "none",
                  hat: saved.hat,
                  face: saved.face || "face1",
                }).catch(console.error);
              }
            }

            if (me && me.shirt === item.id) {
              me.shirt = "none";
            }

            // Clear dialogue and temporary previews
            window.caneSellItem = null;
            window.tryOnItem = null;
            window.tryOnOutfit = null;
            window.canePurchaseMessage = null;

            dialogue.remove();
            renderClothingCatalog();
            return;
          }

          const item = window.tryOnItem;
          if (!item) return;

          // Purchase the outfit through the server
          const token = sessionStorage.getItem("cheeseAccountToken");

          if (!token) {
            dialogue.firstChild.textContent =
              "🐭 Cane: Please log in to purchase outfits.";
            return;
          }

          buyButton.disabled = true;

          try {
            // Purchase clothing or accessories through the correct endpoint
            const isAccessory = item.id.startsWith("accessory");

            const result = await api(
              isAccessory ? "/account/buy-accessory" : "/account/buy-outfit",
              {
                token,
                ...(isAccessory
                  ? { accessoryId: item.id }
                  : { outfitId: item.id }),
              },
            );

            if (!result.success) {
              throw new Error(result.error || "Purchase failed.");
            }

            coins = Number(result.cheese_balance);

            // Update the correct inventory after purchasing
            if (isAccessory) {
              if (!ownedAccessories.includes(result.accessoryId)) {
                ownedAccessories.push(result.accessoryId);
              }
            } else {
              if (!ownedClothes.includes(result.outfitId)) {
                ownedClothes.push(result.outfitId);
              }
            }
          } catch (error) {
            dialogue.firstChild.textContent = `🐭 Cane: ${error.message}`;
            return;
          } finally {
            buyButton.disabled = false;
          }

          // Restore the previously equipped appearance
          if (me) {
            me.shirt = saved.shirt || "none";
            me.hat = saved.hat || "none";
          }

          // Clear the temporary previews
          window.tryOnOutfit = null;
          window.tryOnAccessory = null;
          window.tryOnItem = null;
          window.canePurchaseMessage = null;

          // Close dialogue and refresh catalog
          dialogue.remove();
          renderClothingCatalog();
        };

        const noButton = document.createElement("button");
        noButton.textContent = "No Thanks";
        noButton.onclick = (event) => {
          event.stopPropagation();
          // Cancel selling without changing ownership or Cheese
          if (window.caneSellItem) {
            window.caneSellItem = null;
            window.canePurchaseMessage = null;

            dialogue.remove();
            return;
          }

          // Remove the temporary outfit preview
          window.tryOnOutfit = null;
          window.tryOnAccessory = null;
          window.tryOnItem = null;
          window.canePurchaseMessage = null;

          // Restore the player's saved outfit
          if (me) {
            me.shirt = saved.shirt || "none";
          }

          // Close Cane's purchase dialogue
          document.querySelector("#gameCanvasWrapper .npc-dialogue")?.remove();
        };

        for (const button of [buyButton, noButton]) {
          Object.assign(button.style, {
            background: "#966746",
            color: "white",
            border: "none",
            borderRadius: "8px",
            padding: "6px",
            fontSize: "inherit",
            cursor: "pointer",
          });
        }

        choices.append(buyButton, noButton);
        dialogue.appendChild(choices);
      }

      dialogue.onclick = () => dialogue.remove();

      return;
    }
  }

  if (editing) {
    if (selected === "remove") {
      let best = -1,
        dist = 55;
      layout.items.forEach((i, n) => {
        const d = Math.hypot(i.x - x, i.y - y);
        if (d < dist) {
          dist = d;
          best = n;
        }
      });
      if (best >= 0) layout.items.splice(best, 1);
    } else if (y >= 160 && layout.items.length < 30)
      layout.items.push({ type: selected, x, y });
    saveHome();
    return;
  }
// Place collision polygon points
if (collisionEditorAllowed && collisionEditorActive) {
  if (!Object.hasOwn(publicAreas, area) || currentShop) return;

  collisionDraftPoints.push({
    x: Math.round(x),
    y: Math.round(y),
  });

  keys.clear();
  target = null;

  $("collisionStatus").textContent =
    `${collisionDraftPoints.length} points placed`;

  return;
}
  // Check whether another player's character was clicked
  const clickedPlayer = getClickedPlayer(x, y);

  if (clickedPlayer) {
    openPlayerProfile(clickedPlayer);
    return;
  }

  target = { x, y };
};

// Open another player's profile
function openPlayerProfile(clickedPlayer) {
  // Stop movement while viewing a profile
  keys.clear();
  target = null;
  // Remember which player's profile the admin is viewing
  window.selectedCurrencyPlayerId = clickedPlayer.id;

  // Keep admin controls hidden until permissions are verified
  $("adminCurrencyManager").hidden = true;
  $("toggleAdminTools").hidden = true;
  $("toggleAdminTools").textContent = "🧀 Admin Tools";
  $("adminCheeseAmount").value = "";
  $("adminCurrencyMessage").textContent = "";

  // Display the selected player's name
  $("publicProfileName").textContent = clickedPlayer.name;

  $("publicProfileBio").textContent =
    clickedPlayer.bio || "This player hasn't written a biography yet.";

  // Open the public profile
  $("closet").close();
  $("playerListPanel").hidden = true;
  $("publicProfile").show();
  // Check server-side currency management permissions
  const adminCurrencyManager = $("adminCurrencyManager");
  const selectedPlayerId = clickedPlayer.id;
  const accountToken = sessionStorage.getItem("cheeseAccountToken");

  $("adminTargetBalance").textContent = "Current balance: Loading...";

  if (accountToken && !clickedPlayer.isGuest) {
    api("/account/currency-permission", {
      token: accountToken,
      targetUsername: clickedPlayer.name,
    })
      .then((result) => {
        // Only update the currently selected profile
        if (
          result.canManageCurrency === true &&
          window.selectedCurrencyPlayerId === selectedPlayerId &&
          sessionStorage.getItem("cheeseAccountToken") === accountToken &&
          $("publicProfile").open
        ) {
          $("adminTargetBalance").textContent =
            `Current balance: 🧀 ${result.cheese_balance}`;

          $("toggleAdminTools").hidden = false;
        }
      })
      .catch((error) => {
        console.error("Admin balance lookup failed:", error);

        if (window.selectedCurrencyPlayerId === selectedPlayerId) {
          adminCurrencyManager.hidden = true;
        }
      });
  }
  previewPublicPlayer(clickedPlayer);
}
setInterval(() => session && api("/ping").catch(() => {}), 12000);
window.addEventListener("pagehide", () => {
  if (session) navigator.sendBeacon("/leave", JSON.stringify(session));
});
function rect(x, y, w, h, c, r = 12) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}
function circle(x, y, r, c) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function label(t, x, y, c = "#334637", size = 17) {
  ctx.font = `bold ${size}px system-ui`;
  ctx.textAlign = "center";
  ctx.fillStyle = c;
  ctx.fillText(t, x, y);
}
function tree(x, y) {
  rect(x - 6, y, 12, 30, "#785a40");
  circle(x, y - 5, 28, "#608e59");
  circle(x - 12, y - 14, 20, "#7aa66b");
  circle(x + 12, y - 14, 20, "#719d61");
}
function building(x, y, w, h, name, emoji) {
  rect(x + 5, y + 8, w, h, "#76916c");
  rect(x, y, w, h, "#f5dfb2");
  rect(x - 8, y - 8, w + 16, 35, "#b97759");
  label(name, x + w / 2, y + 16, "#fff4da");
  rect(x + w / 2 - 22, y + h - 42, 44, 42, "#80604b");
  label(emoji, x + w / 2, y + 62, "#554432", 32);
}

function world() {
  // Display Cane's Threads dressing room
  if (currentShop === "clothing") {
    // 1. Draw dressing-room background
    if (clothingRoomImage.complete && clothingRoomImage.naturalWidth > 0) {
      ctx.drawImage(clothingRoomImage, 0, 0, 1000, 600);
    }

    // 2. Draw clothing catalog
    if (clothingCatalogImg.complete && clothingCatalogImg.naturalWidth > 0) {
      // Draw catalog at its original dimensions
      ctx.drawImage(clothingCatalogImg, 0, 0);
    }

    // 3. Draw shopkeeper over the catalog
    if (clothingNPC.complete && clothingNPC.naturalWidth > 0) {
      ctx.drawImage(clothingNPC, 0, 0, 1000, 600);
    }

    // Display Cheese balance in the top-right corner
    const cheeseBalance =
      document.getElementById("shopCoins")?.textContent ?? "0";

    ctx.save();

    // Currency display background
    ctx.fillStyle = "rgba(40, 35, 30, 0.85)";
    ctx.beginPath();
    ctx.roundRect(840, 20, 140, 50, 12);
    ctx.fill();

    // Currency text
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 24px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`🧀 ${cheeseBalance}`, 910, 45);

    ctx.restore();

    return;
  }

  // Display Shopping District
  if (townImage.complete && townImage.naturalWidth > 0) {
    ctx.drawImage(townImage, 0, 0, 1000, 600);
  }
}

function drawHome(h) {
  rect(0, 0, 1000, 600, h.floor, 0);
  rect(0, 0, 1000, 150, h.wall, 0);
  rect(0, 145, 1000, 10, "#80684d", 0);
  for (let y = 175; y < 600; y += 55) {
    ctx.strokeStyle = "#00000012";
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1000, y);
    ctx.stroke();
  }
  rect(90, 25, 115, 90, "#fff3d7");
  rect(98, 33, 99, 74, "#a6dbea");
  rect(145, 33, 5, 74, "#fff3d7", 0);
  rect(98, 68, 99, 5, "#fff3d7", 0);
  for (const i of [...h.items].sort((a, b) => a.y - b.y)) {
    label(i.type, i.x, i.y + 15, "#fff", 52);
  }
}
async function go(a) {
  if (!session) return;
  try {
    await api("/area", { area: a });
    area = a;
    // Reset collision editor when changing areas
if (collisionEditorAllowed) {
  collisionEditorActive = false;
  collisionRemoveMode = false;
  collisionDraftPoints.length = 0;

  $("collisionDraw").textContent = "Draw Polygon";
  $("collisionRemove").textContent = "Remove Wall";
  $("collisionStatus").textContent = "Ready";
}

    // Close Cane's Threads when changing locations
    currentShop = null;
    document.body.classList.remove("in-clothing-shop");

    // Hide the Exit Shop button
    $("exitShop").hidden = true;

    // Remove Cane's dialogue
    document.querySelector("#gameCanvasWrapper .npc-dialogue")?.remove();

    // Cancel unfinished shop interactions
    window.canePurchaseMessage = null;
    window.caneSellItem = null;
    window.tryOnItem = null;
    window.tryOnAccessory = null;
    window.tryOnOutfit = null;

    // Reset Cane's conversation
    caneDialogueIndex = 0;
    nearbyShop = null;

    editing = false;
    $("editor").hidden = true;
    $("decorate").hidden = a !== session.id;
    target = null;
    keys.clear();

    if (me) {
      // Use the destination's configured spawn point
      const spawn = Object.hasOwn(publicAreas, a)
        ? publicAreas[a].spawn
        : { x: 500, y: 350 };

      me.x = spawn.x;
      me.y = spawn.y;

      me.dirty = true;
    }

    $("areaTitle").textContent = Object.hasOwn(publicAreas, a)
      ? publicAreas[a].name
      : a === session.id
        ? "My home"
        : (players.find((p) => p.id === a)?.name || "Friend") + "’s home";
  } catch (e) {
    $("status").textContent = e.message;
  }
}
function saveHome() {
  saved.home = layout;
  persist();
  api("/home", { home: layout }).catch(
    (e) => ($("status").textContent = e.message),
  );
}
$("myHome").onclick = () => go(session?.id);
// Open the travel map
$("town").onclick = () => {
  if (!session) return;

  const destinations = $("travelDestinations");
  destinations.replaceChildren();

  // Generate a button for every public area
  for (const [id, config] of Object.entries(publicAreas)) {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = config.name;
    button.disabled = area === id && !currentShop;

    button.onclick = async () => {
      $("travelMap").close();
      await go(id);
    };

    destinations.appendChild(button);
  }

  keys.clear();
  target = null;

  $("travelMap").showModal();
};

// Close the travel map
$("closeTravelMap").onclick = () => {
  $("travelMap").close();
};
$("decorate").onclick = () => {
  editing = true;
  keys.clear();
  target = null;
  $("editor").hidden = false;
  $("wall").value = layout.wall;
  $("floor").value = layout.floor;
};
$("finish").onclick = () => {
  editing = false;
  $("editor").hidden = true;
};
for (const type of [...furniture, "remove"]) {
  const b = document.createElement("button");
  b.textContent = type === "remove" ? "Remove" : type;
  b.onclick = () => {
    selected = type;
    for (const el of $("furniture").children) el.style.outline = "";
    b.style.outline = "2px solid #f4cd79";
  };
  $("furniture").append(b);
}
$("wall").oninput = () => {
  layout.wall = $("wall").value;
  saveHome();
};
$("floor").oninput = () => {
  layout.floor = $("floor").value;
  saveHome();
};
$("face").addEventListener("change", preview);
function preview() {
  const c = $("preview").getContext("2d");

  // Clear previous preview
  c.clearRect(0, 0, 200, 200);

  const width = 170;
  const height = 170;
  const x = 100 - width / 2;
  const y = 15;

  // Draw base character
  if (characterImage.complete && characterImage.naturalWidth > 0) {
    // Preview customized fur color
    const coloredFur = getColoredFur($("fur").value);

    if (coloredFur) {
      c.drawImage(coloredFur, x, y, width, height);
    }
  }

  // Preview the selected outfit
  const previewOutfit = outfitImages[$("shirt").value];

  if (
    previewOutfit &&
    previewOutfit.complete &&
    previewOutfit.naturalWidth > 0
  ) {
    c.drawImage(previewOutfit, x, y, width, height);
  }

  // Preview selected face
  const faceImage = faceImages[$("face").value];

  if (faceImage && faceImage.complete && faceImage.naturalWidth > 0) {
    c.drawImage(faceImage, x, y, width, height);
  }

  // Draw selected accessory
  const accessoryImage = accessoryImages[$("hat").value];

  if (
    accessoryImage &&
    accessoryImage.complete &&
    accessoryImage.naturalWidth > 0
  ) {
    c.drawImage(accessoryImage, x, y, width, height);
  }
}

/* Draw another player's mouse in their public profile */
function previewPublicPlayer(player) {
  const canvas = $("publicProfilePreview");
  const c = canvas.getContext("2d");

  c.clearRect(0, 0, 200, 200);

  const width = 170;
  const height = 170;
  const x = 100 - width / 2;
  const y = 15;

  // Draw player's fur
  const coloredFur = getColoredFur(player.color || "#ffffff");

  if (coloredFur) {
    c.drawImage(coloredFur, x, y, width, height);
  }

  // Draw player's outfit
  const outfit = outfitImages[player.shirt];

  if (outfit && outfit.complete && outfit.naturalWidth > 0) {
    c.drawImage(outfit, x, y, width, height);
  }

  // Draw player's face
  const face = faceImages[player.face || "face1"];

  if (face && face.complete && face.naturalWidth > 0) {
    c.drawImage(face, x, y, width, height);
  }

  // Draw player's accessory
  const accessory = accessoryImages[player.hat];

  if (accessory && accessory.complete && accessory.naturalWidth > 0) {
    c.drawImage(accessory, x, y, width, height);
  }
}

{
  const c = $("preview").getContext("2d");
  c.clearRect(0, 0, 200, 110);
  c.fillStyle = $("shirt").value;
  c.beginPath();
  c.ellipse(100, 77, 25, 25, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = $("fur").value;
  for (const [x, y, r] of [
    [80, 38, 13],
    [120, 38, 13],
    [100, 55, 25],
  ]) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = "#232323";
  for (const x of [92, 108]) {
    c.beginPath();
    c.arc(x, 53, 3, 0, Math.PI * 2);
    c.fill();
  }
  c.font = "27px system-ui";
  c.textAlign = "center";
  c.fillText($("hat").value === "none" ? "" : $("hat").value, 100, 34);
}

/* Close another player's public Profile */
$("closePublicProfile").onclick = () => {
  $("publicProfile").close();
};
$("toggleAdminTools").onclick = () => {
  const button = $("toggleAdminTools");
  const manager = $("adminCurrencyManager");

  if (button.hidden) return;

  manager.hidden = !manager.hidden;

  button.textContent = manager.hidden
    ? "🧀 Admin Tools"
    : "🧀 Hide Admin Tools";
};
// Toggle personal admin tools
$("togglePersonalAdminTools").onclick = () => {
  const button = $("togglePersonalAdminTools");
  const manager = $("personalAdminCurrencyManager");

  if (button.hidden) return;

  manager.hidden = !manager.hidden;

  button.textContent = manager.hidden
    ? "🧀 Admin Tools"
    : "🧀 Hide Admin Tools";
};
// Personal Admin Currency Manager
async function adjustPersonalCheese(action) {
  const amount = Number($("personalAdminAmount").value);
  const message = $("personalAdminMessage");
  const token = sessionStorage.getItem("cheeseAccountToken");

  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000000) {
    message.textContent = "Enter a valid whole number.";
    return;
  }

  if (
    !token ||
    !session?.id ||
    $("togglePersonalAdminTools").hidden ||
    $("personalAdminCurrencyManager").hidden
  ) {
    return;
  }

  const giveButton = $("personalAdminGive");
  const takeButton = $("personalAdminTake");

  giveButton.disabled = true;
  takeButton.disabled = true;

  message.textContent = "Updating Cheese...";

  try {
    const result = await api("/account/manage-cheese", {
      token,
      targetPlayerId: session.id,
      targetUsername: saved.name || session.name,
      action,
      amount,
    });

    if (!result.success) {
      throw new Error(result.error || "Currency update failed.");
    }

    if (sessionStorage.getItem("cheeseAccountToken") !== token) {
      return;
    }

    coins = Number(result.cheese_balance);

    $("personalAdminBalance").textContent = `Current balance: 🧀 ${coins}`;

    if (currentShop === "clothing") {
      $("shopCoins").textContent = coins;
    }

    $("personalAdminAmount").value = "";
    message.textContent = "Balance updated!";
  } catch (error) {
    message.textContent = error.message || "Currency update failed.";
  } finally {
    giveButton.disabled = false;
    takeButton.disabled = false;
  }
}

$("personalAdminGive").onclick = () => adjustPersonalCheese("give");
$("personalAdminTake").onclick = () => adjustPersonalCheese("take");
// Admin Currency Manager — give or take Cheese
async function adjustPlayerCheese(action) {
  const amount = Number($("adminCheeseAmount").value);
  const message = $("adminCurrencyMessage");
  const token = sessionStorage.getItem("cheeseAccountToken");
  const targetPlayerId = window.selectedCurrencyPlayerId;

  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000000) {
    message.textContent = "Enter a whole number between 1 and 1,000,000.";
    return;
  }

  if (!token || !targetPlayerId || $("adminCurrencyManager").hidden) {
    message.textContent = "Currency management is unavailable.";
    return;
  }

  const giveButton = $("adminGiveCheese");
  const takeButton = $("adminTakeCheese");

  giveButton.disabled = true;
  takeButton.disabled = true;
  message.textContent = "Updating Cheese balance...";

  try {
    const result = await api("/account/manage-cheese", {
      token,
      targetPlayerId,
      targetUsername: $("publicProfileName").textContent,
      action,
      amount,
    });

    if (!result.success) {
      throw new Error(result.error || "Currency update failed.");
    }

    message.textContent = `${result.username} now has ${result.cheese_balance} Cheese.`;
    if (
      window.selectedCurrencyPlayerId === targetPlayerId &&
      $("publicProfile").open &&
      sessionStorage.getItem("cheeseAccountToken") === token
    ) {
      $("adminTargetBalance").textContent =
        `Current balance: 🧀 ${result.cheese_balance}`;
    }
  } catch (error) {
    message.textContent = error.message || "Currency update failed.";
  } finally {
    giveButton.disabled = false;
    takeButton.disabled = false;
  }
}

$("adminGiveCheese").onclick = () => adjustPlayerCheese("give");
$("adminTakeCheese").onclick = () => adjustPlayerCheese("take");

/* Profile wardrobe navigation */
let wardrobeCategory = "outfits";
let wardrobePage = 0;
const wardrobeItemsPerPage = 4;

/* Switch between wardrobe categories */
document.querySelectorAll("#wardrobeTabs .wardrobe-tab").forEach((button) => {
  button.addEventListener("click", () => {
    wardrobeCategory = button.dataset.category;
    wardrobePage = 0;

    // Highlight the selected bookmark
    document.querySelectorAll("#wardrobeTabs .wardrobe-tab").forEach((tab) => {
      tab.classList.toggle("active", tab === button);
    });

    renderProfileOutfits();
  });
});

/* Profile wardrobe — Previous page */
$("wardrobePrev").onclick = () => {
  if (wardrobePage > 0) {
    wardrobePage--;
    renderProfileOutfits();
  }
};

/* Profile wardrobe — Next page */
$("wardrobeNext").onclick = () => {
  wardrobePage++;
  renderProfileOutfits();
};

/* Display outfits, faces, and accessories in Profile */
function renderProfileOutfits() {
  const grid = $("profileOutfitGrid");
  if (!grid) return;

  grid.innerHTML = "";

  let items = [];
  let selector = null;

  // OUTFITS — purchased items only
  if (wardrobeCategory === "outfits") {
    selector = $("shirt");

    items = [
      { id: "none", name: "No Outfit", image: null },
      ...clothingCatalog.filter((item) => ownedClothes.includes(item.id)),
    ];
  }

  // FACES — display all available face styles
  else if (wardrobeCategory === "faces") {
    selector = $("face");

    items = [
      {
        id: "face1",
        name: "Face 1",
        image: "/assets/characters/faces/face1.png",
      },
      {
        id: "face2",
        name: "Face 2",
        image: "/assets/characters/faces/face2.png",
      },
      {
        id: "face3",
        name: "Face 3",
        image: "/assets/characters/faces/face3.png",
      },
      {
        id: "face4",
        name: "Face 4",
        image: "/assets/characters/faces/face4.png",
      },
    ];
  }

  // ACCESSORIES — display free and owned accessories
  else if (wardrobeCategory === "accessories") {
    selector = $("hat");

    const freeAccessories = [
      "none",
      "accessory1",
      "accessory2",
      "accessory3",
      "accessory4",
    ];

    items = Array.from(selector.options)
      .filter(
        (option) =>
          freeAccessories.includes(option.value) ||
          ownedAccessories.includes(option.value),
      )
      .map((option) => ({
        id: option.value,
        name: option.textContent,
        image:
          option.value === "none" ? null : accessoryImages[option.value]?.src,
      }));
  }

  // Show only four items per page
  const totalPages = Math.max(
    1,
    Math.ceil(items.length / wardrobeItemsPerPage),
  );

  wardrobePage = Math.min(wardrobePage, totalPages - 1);

  const start = wardrobePage * wardrobeItemsPerPage;
  const visibleItems = items.slice(start, start + wardrobeItemsPerPage);

  // Create inventory buttons
  for (const item of visibleItems) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "profile-outfit-item";
    button.title = item.name;

    // Highlight current selection
    if (selector.value === item.id) {
      button.classList.add("selected");
    }

    if (item.image) {
      const image = document.createElement("img");
      image.alt = item.name;

      if (wardrobeCategory === "accessories") {
        const original = new Image();

        original.onload = () => {
          image.src = cropAccessoryThumbnail(original);
        };

        original.onerror = () => {
          image.src = item.image;
        };

        original.src = item.image;
      } else {
        image.src = item.image;
      }

      button.appendChild(image);
    } else {
      button.textContent = item.emoji || "None";
    }

    // Equip or preview selected item
    button.onclick = () => {
      selector.value = item.id;

      renderProfileOutfits();
      preview();
    };

    grid.appendChild(button);
  }

  // Update page indicator
  $("wardrobePage").textContent = `${wardrobePage + 1} / ${totalPages}`;

  $("wardrobePrev").disabled = wardrobePage === 0;
  $("wardrobeNext").disabled = wardrobePage >= totalPages - 1;
}

/* Show purchased outfits in the Profile dropdown */
function updateProfileOutfits() {
  const dropdown = $("shirt");

  // Remember the currently equipped outfit
  const equipped = saved.shirt || "none";

  // Clear the dropdown
  dropdown.innerHTML = "";

  // Always allow removing an outfit
  dropdown.add(new Option("No outfit", "none"));

  // Add purchased outfits
  for (const item of clothingCatalog) {
    if (ownedClothes.includes(item.id)) {
      dropdown.add(new Option(item.name, item.id));
    }
  }

  // Select the equipped outfit if it's available
  dropdown.value = [...dropdown.options].some(
    (option) => option.value === equipped,
  )
    ? equipped
    : "none";
}

/* Profile biography edit mode */
$("editBio").onclick = () => {
  const bioEditor = $("profileBio");
  const bioDisplay = $("profileBioDisplay");
  const editButton = $("editBio");

  if (bioEditor.hidden) {
    // Enter edit mode
    bioEditor.hidden = false;
    bioDisplay.hidden = true;
    editButton.textContent = "Done Editing";
    bioEditor.focus();
  } else {
    // Return to view mode
    bioEditor.hidden = true;
    bioDisplay.hidden = false;
    bioDisplay.textContent = bioEditor.value.trim() || "No biography yet.";
    editButton.textContent = "Edit Bio";
  }
};
// Open the player list panel
$("viewPlayers").onclick = () => {
  if (!session) return;

  const panel = $("playerListPanel");
  panel.hidden = !panel.hidden;
};

// Close the player list panel
$("closePlayerList").onclick = () => {
  $("playerListPanel").hidden = true;
};
$("dress").onclick = () => {
  if (!session) return;
  // Reset personal admin controls
  $("togglePersonalAdminTools").hidden = true;
  $("personalAdminCurrencyManager").hidden = true;
  $("togglePersonalAdminTools").textContent = "🧀 Admin Tools";
  $("personalAdminAmount").value = "";
  $("personalAdminMessage").textContent = "";

  // Verify personal admin permissions
  const personalToken = sessionStorage.getItem("cheeseAccountToken");

  if (personalToken) {
    api("/account/currency-permission", {
      token: personalToken,
      targetUsername: saved.name || session.name,
    })
      .then((result) => {
        if (
          result.canManageCurrency === true &&
          $("closet").open &&
          sessionStorage.getItem("cheeseAccountToken") === personalToken
        ) {
          $("togglePersonalAdminTools").hidden = false;
          $("personalAdminBalance").textContent =
            `Current balance: 🧀 ${result.cheese_balance}`;
        }
      })
      .catch(console.error);
  }
  $("profilePlayerName").textContent =
    saved.name || session?.name || me?.name || "My Mouse";
  $("fur").value = saved.color || "#ffffff";
  updateProfileOutfits();
  renderProfileOutfits();
  $("hat").value = saved.hat || "none";
  $("face").value = saved.face || "face1";

  keys.clear();
  target = null;
  // Load the player's saved biography

  // Load saved biography
  const savedBio = localStorage.getItem("cheeseProfileBio") || "";

  $("profileBio").value = savedBio;
  $("profileBioDisplay").textContent = savedBio.trim() || "No biography yet.";

  // Always open Profile in viewing mode
  $("profileBio").hidden = true;
  $("profileBioDisplay").hidden = false;
  $("editBio").textContent = "Edit Bio";

  $("publicProfile").close();
  $("playerListPanel").hidden = true;
  $("closet").show();
  preview();
};

// Leave Cane's Threads
$("closeClothingShop").onclick = () => {
  $("clothingShop").close();

  currentShop = null;
  keys.clear();
  target = null;
};

// Keep shop state synchronized if closed with Escape
$("clothingShop").addEventListener("close", () => {
  currentShop = null;
  keys.clear();
  target = null;
});

for (const id of ["fur", "shirt", "hat"]) $(id).oninput = preview;
$("cancelStyle").onclick = () => $("closet").close();
$("saveStyle").onclick = async () => {
  // Save the player's biography locally
  localStorage.setItem("cheeseProfileBio", $("profileBio").value.trim());

  // Share biography with other players
  if (session) {
    api("/bio", {
      bio: $("profileBio").value.trim(),
    }).catch((error) => {
      console.error("Failed to update biography:", error);
    });
  }

  const data = {
    color: $("fur").value,
    shirt: $("shirt").value,
    hat: $("hat").value,
    face: $("face").value,
  };

  try {
    await api("/style", data);
    // Update the active player's appearance
    if (me) {
      Object.assign(me, data);
    }
    Object.assign(saved, data);
    persist();
    $("closet").close();
  } catch (e) {
    $("status").textContent = e.message;
  }
};

/* Find a player clicked in the Shopping District */
function getClickedPlayer(x, y) {
  if (!Object.hasOwn(publicAreas, area) || currentShop === "clothing") {
    return null;
  }

  // Check from nearest rendered player backward
  const visiblePlayers = players
    .filter((p) => p.area === area && p.id !== session?.id)
    .sort((a, b) => b.y - a.y);

  return (
    visiblePlayers.find((p) => {
      const halfWidth = 32;
      const height = 64;

      return (
        x >= p.x - halfWidth &&
        x <= p.x + halfWidth &&
        y >= p.y - height + 20 &&
        y <= p.y + 20
      );
    }) || null
  );
}

function avatar(p) {
  const width = 64;
  const height = 64;

  // Track walking direction
  const previous = playerDirections.get(p.id) || {
    x: p.x,
    facingRight: false,
  };

  if (p.x > previous.x) {
    previous.facingRight = true;
  } else if (p.x < previous.x) {
    previous.facingRight = false;
  }

  // Detect player movement
  const now = performance.now();

  if (p.x !== previous.x || (previous.y !== undefined && p.y !== previous.y)) {
    previous.lastMove = now;
    $("exitShop").onclick = () => {
      document.body.classList.remove("in-clothing-shop");
      // Return to Shopping District
      currentShop = null;

      // Close Cane's dialogue when leaving the shop
      document.querySelector("#gameCanvasWrapper .npc-dialogue")?.remove();

      // Cancel any unfinished purchase or sale
      window.canePurchaseMessage = null;
      window.caneSellItem = null;
      window.tryOnItem = null;
      window.tryOnAccessory = null;
      window.tryOnOutfit = null;

      // Reset Cane's regular conversation
      caneDialogueIndex = 0;

      // Prevent immediately reopening the shop
      nearbyShop = "clothing";

      // Move the player away from the doorway
      if (me) {
        me.x = 800;
        me.y = 500;
        me.dirty = true;
      }

      // Hide exit button
      $("exitShop").hidden = true;

      // Stop movement
      keys.clear();
      target = null;

      console.log("Returned to Shopping District");
    };
  }

  previous.x = p.x;
  previous.y = p.y;

  // Check whether the character is walking

  const isMoving =
    currentShop !== "clothing" && now - (previous.lastMove ?? -Infinity) < 150;

  playerDirections.set(p.id, previous);

  // Hopping animation settings
  const hopHeight = 7;
  const hopSpeed = 5;
  const squashAmount = 0.1;

  // Calculate hopping animation
  const phase = ((now / 1000) * hopSpeed) % 1;

  // Calculate the player's server-controlled jump
  const jumpElapsed = Date.now() + serverTimeOffset - (p.jumpStartTime || 0);
  const jumpProgress = jumpElapsed / jumpDuration;

  const isJumping = jumpProgress >= 0 && jumpProgress < 1;

  // Preserve the normal walking animation
  const walkingHop =
    isMoving && !isJumping ? 4 * phase * (1 - phase) * hopHeight : 0;

  // Display jumping for all players
  const jumpHop = isJumping
    ? 4 * jumpProgress * (1 - jumpProgress) * jumpHeight
    : 0;

  const hop = walkingHop + jumpHop;

  const squash = isMoving
    ? Math.pow(Math.abs(2 * phase - 1), 12) * squashAmount
    : 0;

  // Dynamic hopping shadow
  const airProgress = Math.min(1, hop / Math.max(1, hopHeight));

  ctx.save();
  ctx.globalAlpha = 0.18 - airProgress * 0.08;
  ctx.fillStyle = "#000";
  ctx.beginPath();

  ctx.ellipse(
    p.x,
    p.y + 18,
    24 - airProgress * 6,
    7 - airProgress * 2,
    0,
    0,
    Math.PI * 2,
  );

  ctx.fill();
  ctx.restore();

  // Draw character artwork
  if (characterImage.complete && characterImage.naturalWidth > 0) {
    ctx.save();

    ctx.translate(p.x, p.y);

    // Apply hopping animation
    ctx.translate(0, 20 - hop);

    // Squash and stretch when landing
    ctx.scale(1 + squash * 0.65, 1 - squash);

    // Keep the animation anchored to the feet
    ctx.translate(0, -20);

    // Always face right inside Cane's Threads
    const facingRight =
      currentShop === "clothing" ? true : previous.facingRight;

    if (facingRight) {
      ctx.scale(-1, 1);
    }

    // Draw customized fur color
    const coloredFur = getColoredFur(p.color);

    if (coloredFur) {
      ctx.drawImage(coloredFur, -width / 2, -height + 20, width, height);
    }

    // Draw the player's equipped clothing
    const equippedOutfit =
      outfitImages[
        currentShop === "clothing" && p.id === session?.id && window.tryOnOutfit
          ? window.tryOnOutfit
          : p.shirt
      ];

    if (
      equippedOutfit &&
      equippedOutfit.complete &&
      equippedOutfit.naturalWidth > 0
    ) {
      ctx.drawImage(equippedOutfit, -width / 2, -height + 20, width, height);
    }

    // Draw face layer
    const faceImage = faceImages[p.face || "face1"];

    if (faceImage && faceImage.complete && faceImage.naturalWidth > 0) {
      ctx.drawImage(faceImage, -width / 2, -height + 20, width, height);
    }

    // Draw equipped or temporarily previewed accessory
    const accessoryImage =
      accessoryImages[
        currentShop === "clothing" &&
        p.id === session?.id &&
        window.tryOnAccessory
          ? window.tryOnAccessory
          : p.hat || "none"
      ];
    if (
      accessoryImage &&
      accessoryImage.complete &&
      accessoryImage.naturalWidth > 0
    ) {
      ctx.drawImage(accessoryImage, -width / 2, -height + 20, width, height);
    }

    ctx.restore();
  }

  // Hide player name tag inside Cane's Threads
  if (currentShop !== "clothing") {
    const displayName = p.isGuest ? `[Guest] ${p.name}` : p.name;
    label(displayName, p.x, p.y - height, "#28382c", 14);
  }

  // Draw player reactions
  if (p.emote) {
    label(p.emote, p.x, p.y - height - 20, "#fff", 25);
  }
}

let prev = performance.now();

/* Shopping District collision zones */


const townCollisions = [
  {
    points: [
      { x: -1, y: 419 },
      { x: 47, y: 407 },
      { x: 45, y: 434 },
      { x: 99, y: 455 },
      { x: 98, y: 373 },
      { x: 211, y: 377 },
      { x: 212, y: 460 },
      { x: 241, y: 456 },
      { x: 294, y: 425 },
      { x: 293, y: 403 },
      { x: 341, y: 404 },
      { x: 341, y: 423 },
      { x: 383, y: 441 },
      { x: 464, y: 450 },
      { x: 531, y: 445 },
      { x: 526, y: 347 },
      { x: 587, y: 338 },
      { x: 593, y: 433 },
      { x: 615, y: 419 },
      { x: 628, y: 400 },
      { x: 680, y: 399 },
      { x: 685, y: 430 },
      { x: 692, y: 433 },
      { x: 691, y: 349 },
      { x: 749, y: 351 },
      { x: 747, y: 436 },
      { x: 749, y: 455 },
      { x: 810, y: 464 },
      { x: 930, y: 433 },
      { x: 935, y: 418 },
      { x: 998, y: 434 },
      { x: 993, y: 3 },
      { x: 0, y: 4 },
    ],
  },
];
// Save collision walls for every public area
function saveCollisionWalls() {
  const collisionData = {};

  for (const [id, config] of Object.entries(publicAreas)) {
    collisionData[id] =
      id === "town"
        ? townCollisions
        : config.collisions || [];
  }

  localStorage.setItem(
    "ratSocietyCollisionWalls",
    JSON.stringify(collisionData)
  );
}
// Local collision editor settings
const collisionEditorAllowed = ["localhost", "127.0.0.1"].includes(
  window.location.hostname,
);

let collisionEditorActive = false;
let showCollisionWalls = false;
let collisionDraftPoints = [];
let collisionRemoveMode = false;
// Restore locally saved collision walls
function loadCollisionWalls() {
  if (!collisionEditorAllowed) return;

  try {
    const savedWalls = JSON.parse(
      localStorage.getItem("ratSocietyCollisionWalls") || "{}"
    );

    for (const [id, config] of Object.entries(publicAreas)) {
      if (!Array.isArray(savedWalls[id])) continue;

      if (id === "town") {
        townCollisions.splice(
          0,
          townCollisions.length,
          ...savedWalls[id]
        );
      } else {
        config.collisions = savedWalls[id];
      }
    }
  } catch (error) {
    console.error("Unable to restore collision walls:", error);
  }
}

// loadCollisionWalls();
// Create the local collision editor toolbar
if (collisionEditorAllowed) {
  const toolbar = document.createElement("div");

  toolbar.id = "collisionEditorToolbar";

  toolbar.innerHTML = `
    <strong>🧱 Collision Editor</strong>
    <button id="collisionToggle">Show Walls</button>
    <button id="collisionDraw">Draw Polygon</button>
    <button id="collisionUndo">Undo Point</button>
    <button id="collisionFinish">Finish Polygon</button>
    <button id="collisionClear">Clear Draft</button>
    <button id="collisionRemove">Remove Wall</button>
    <button id="collisionExport">Export Walls</button>
    <button id="collisionExportAll">Export All</button>
    <span id="collisionStatus">Ready</span>
  `;

  document.body.appendChild(toolbar);
  // Toggle collision wall visibility
  $("collisionToggle").onclick = () => {
    showCollisionWalls = !showCollisionWalls;

    $("collisionToggle").textContent = showCollisionWalls
      ? "Hide Walls"
      : "Show Walls";

    $("collisionStatus").textContent = showCollisionWalls
      ? "Walls visible"
      : "Walls hidden";
  };
  // Activate collision wall removal mode
$("collisionRemove").onclick = () => {
  if (!session || !Object.hasOwn(publicAreas, area) || currentShop) {
    $("collisionStatus").textContent = "Enter a public area first";
    return;
  }

  collisionRemoveMode = !collisionRemoveMode;
  collisionEditorActive = false;
  collisionDraftPoints = [];

  keys.clear();
  target = null;

  if (collisionRemoveMode) {
    showCollisionWalls = true;
  }

  $("collisionDraw").textContent = "Draw Polygon";

  $("collisionToggle").textContent =
    showCollisionWalls ? "Hide Walls" : "Show Walls";

  $("collisionRemove").textContent =
    collisionRemoveMode ? "Cancel Removal" : "Remove Wall";

  $("collisionStatus").textContent =
    collisionRemoveMode
      ? "Click a wall to remove it"
      : "Removal cancelled";
};
  // Activate polygon drawing mode
$("collisionDraw").onclick = () => {
  if (!session || !Object.hasOwn(publicAreas, area) || currentShop) {
    $("collisionStatus").textContent = "Enter a public area first";
    return;
  }

collisionRemoveMode = false;
$("collisionRemove").textContent = "Remove Wall";

collisionEditorActive = !collisionEditorActive;
collisionDraftPoints = [];

  if (collisionEditorActive) {
    showCollisionWalls = true;
    keys.clear();
    target = null;
  }

  $("collisionToggle").textContent =
    showCollisionWalls ? "Hide Walls" : "Show Walls";

  $("collisionDraw").textContent =
    collisionEditorActive ? "Cancel Drawing" : "Draw Polygon";

  $("collisionStatus").textContent =
    collisionEditorActive
      ? "Click the map to place points"
      : "Drawing cancelled";
};
// Export current town collision zones
function exportTownCollisions() {
  if (!Object.hasOwn(publicAreas, area) || currentShop) {
    $("collisionStatus").textContent = "Enter a public area first";
    return;
  }

  const collisions =
    area === "town"
      ? townCollisions
      : publicAreas[area]?.collisions || [];

  const output = JSON.stringify(collisions, null, 2);
  const areaName = publicAreas[area].name;

  navigator.clipboard.writeText(output)
    .then(() => {
      $("collisionStatus").textContent =
        `${areaName} walls copied!`;
    })
    .catch(() => {
      console.log(output);
      $("collisionStatus").textContent =
        `${areaName} walls printed to console.`;
    });
}
// Connect the collision export button
$("collisionExport").onclick = () => {
  if (!collisionEditorAllowed) return;

  exportTownCollisions();
};
// Export collision walls from all public areas
$("collisionExportAll").onclick = async () => {
  if (!collisionEditorAllowed) return;

  const collisionData = {};

  for (const [id, config] of Object.entries(publicAreas)) {
    collisionData[id] =
      id === "town"
        ? townCollisions
        : config.collisions || [];
  }

  const output = JSON.stringify(collisionData, null, 2);

  try {
    await navigator.clipboard.writeText(output);

    $("collisionStatus").textContent =
      "All map walls copied!";
  } catch (error) {
    console.log(output);

    $("collisionStatus").textContent =
      "All map walls printed to console.";
  }
};
// Finish the current collision polygon
$("collisionFinish").onclick = () => {
  if (!collisionEditorAllowed || !collisionEditorActive) return;

  if (collisionDraftPoints.length < 3) {
    $("collisionStatus").textContent =
      "At least 3 points required.";
    return;
  }

const collisions =
  area === "town"
    ? townCollisions
    : (publicAreas[area].collisions ??= []);

collisions.push({
    points: collisionDraftPoints.map(point => ({
      x: point.x,
      y: point.y,
    })),
  });

  collisionDraftPoints.length = 0;
  collisionEditorActive = false;
  showCollisionWalls = true;
saveCollisionWalls();
$("collisionDraw").textContent = "Draw Polygon";
$("collisionToggle").textContent = "Hide Walls";
  $("collisionStatus").textContent = "Polygon created!";
};
// Undo the last polygon point using the toolbar
$("collisionUndo").onclick = () => {
  if (!collisionEditorActive) return;

  collisionDraftPoints.pop();

  $("collisionStatus").textContent =
    `Points: ${collisionDraftPoints.length}`;
};
// Clear all unfinished polygon points
$("collisionClear").onclick = () => {
  if (!collisionEditorActive) return;

  collisionDraftPoints.length = 0;

  $("collisionStatus").textContent =
    "Draft cleared. Click the map to place points.";
};
// Undo the last polygon point using Backspace
window.addEventListener("keydown", (e) => {
  if (!collisionEditorAllowed || !collisionEditorActive) return;

  if (e.key === "Backspace") {
    if (e.target.matches("input, textarea, [contenteditable]")) return;

    e.preventDefault();

    collisionDraftPoints.pop();

    $("collisionStatus").textContent =
      `Points: ${collisionDraftPoints.length}`;
  }
});
}
// Check whether a position is inside a polygon
function isInsidePolygon(x, y, points) {
  let inside = false;

  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];

    const intersects =
      a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x;

    if (intersects) {
      inside = !inside;
    }
  }

  return inside;
}
/* Check whether a position is blocked */
function isTownBlocked(x, y) {
  if (currentShop === "clothing") {
    return false;
  }

  const collisions =
    area === "town" ? townCollisions : publicAreas[area]?.collisions || [];

  return collisions.some((zone) => {
// Custom polygon collision with player buffer
if (Array.isArray(zone.points)) {
const radiusX = 8;
const radiusY = 16;

  if (isInsidePolygon(x, y, zone.points)) {
    return true;
  }

  for (let angle = 0; angle < 360; angle += 45) {
    const radians = angle * Math.PI / 180;
const checkX = x + Math.cos(radians) * radiusX;
const checkY = y + Math.sin(radians) *
  (Math.sin(radians) < 0 ? 5 : radiusY);

    if (isInsidePolygon(checkX, checkY, zone.points)) {
      return true;
    }
  }

  return false;
}

    // Existing rectangular collision
    return (
      x >= zone.x &&
      x <= zone.x + zone.width &&
      y >= zone.y &&
      y <= zone.y + zone.height
    );
  });
}
// Automatic travel between public areas
let entranceTravelPending = false;

async function checkPublicEntrance() {
  if (!session || !me || currentShop || entranceTravelPending) return;

  const entrances = publicAreas[area]?.entrances || [];

  const entrance = entrances.find(
    (zone) =>
      me.x >= zone.x &&
      me.x <= zone.x + zone.width &&
      me.y >= zone.y &&
      me.y <= zone.y + zone.height,
  );

  if (!entrance) return;

  entranceTravelPending = true;
  keys.clear();
  target = null;

  try {
    await go(entrance.destination);
  } finally {
    entranceTravelPending = false;
  }
}
// Draw collision walls for local development
function drawCollisionWalls() {
  if (!collisionEditorAllowed || !showCollisionWalls) return;
  if (currentShop || !Object.hasOwn(publicAreas, area)) return;

  const collisions =
    area === "town"
      ? townCollisions
      : publicAreas[area]?.collisions || [];

  ctx.save();

  ctx.fillStyle = "rgba(255, 0, 0, 0.25)";
  ctx.strokeStyle = "#ff3333";
  ctx.lineWidth = 2;

  for (const zone of collisions) {
    ctx.beginPath();

    if (Array.isArray(zone.points)) {
      if (zone.points.length < 3) continue;

      ctx.moveTo(zone.points[0].x, zone.points[0].y);

      for (const point of zone.points.slice(1)) {
        ctx.lineTo(point.x, point.y);
      }

      ctx.closePath();
    } else {
      ctx.rect(zone.x, zone.y, zone.width, zone.height);
    }

    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}
function tick(t) {
  const dt = Math.min((t - prev) / 1000, 0.05);
  prev = t;

  checkShopEntrance();
  checkPublicEntrance();

  if (me && currentShop !== "clothing") {
    let dx =
        Number(keys.has("d") || keys.has("arrowright")) -
        Number(keys.has("a") || keys.has("arrowleft")),
      dy =
        Number(keys.has("s") || keys.has("arrowdown")) -
        Number(keys.has("w") || keys.has("arrowup"));
    if (target && !dx && !dy) {
      dx = target.x - me.x;
      dy = target.y - me.y;
      if (Math.hypot(dx, dy) < 5) {
        target = null;
        dx = dy = 0;
      }
    }
    const len = Math.hypot(dx, dy);
    if (len) {
      const nextX = Math.max(25, Math.min(975, me.x + (dx / len) * 170 * dt));
      const nextY = Math.max(25, Math.min(575, me.y + (dy / len) * 170 * dt));

// Smooth movement and wall sliding
if (!isTownBlocked(nextX, nextY)) {
  me.x = nextX;
  me.y = nextY;
} else {
  const moveX = nextX - me.x;
  const moveY = nextY - me.y;
  const angle = Math.atan2(moveY, moveX);
  const distance = Math.hypot(moveX, moveY);

  for (let offset = 15; offset <= 90; offset += 15) {
    let moved = false;

    for (const direction of [-1, 1]) {
      const slideAngle =
        angle + direction * offset * Math.PI / 180;

      const slideX = Math.max(25, Math.min(
        975, me.x + Math.cos(slideAngle) * distance
      ));

      const slideY = Math.max(25, Math.min(
        575, me.y + Math.sin(slideAngle) * distance
      ));

      if (!isTownBlocked(slideX, slideY)) {
        me.x = slideX;
        me.y = slideY;
        moved = true;
        break;
      }
    }

    if (moved) break;
  }
}
    }
    if (t - lastSend > 85 && (len || me.dirty)) {
      lastSend = t;
      api("/move", { x: me.x, y: me.y }).catch(() => {});
      me.dirty = !!len;
    } else if (len) me.dirty = true;
  }

  // Camera follows the player when zoomed in
  const useTownCamera =
    Object.hasOwn(publicAreas, area) && currentShop !== "clothing";

  if (useTownCamera) {
    ctx.save();

    // Visible area in original map coordinates
    const viewWidth = 1000 / cameraZoom;
    const viewHeight = 600 / cameraZoom;

    // Center the view on the player
    const cameraX = Math.max(
      0,
      Math.min(1000 - viewWidth, (me?.x ?? 500) - viewWidth / 2),
    );

    const cameraY = Math.max(
      0,
      Math.min(600 - viewHeight, (me?.y ?? 300) - viewHeight / 2),
    );

    // Apply the camera transform
    ctx.scale(cameraZoom, cameraZoom);
    ctx.translate(-cameraX, -cameraY);
  }

  if (area === "town") world();
  if (area === "town") {
    world();
  } else if (Object.hasOwn(publicAreas, area)) {
    // Draw the current public area's background
    const image = publicAreaImages[area];

    if (image && image.complete && image.naturalWidth) {
      ctx.drawImage(image, 0, 0, 1000, 600);
    } else {
      // Temporary background until artwork is available
      ctx.fillStyle = "#e8dfcf";
      ctx.fillRect(0, 0, 1000, 600);
    }
  } else {
    const owner = players.find((p) => p.id === area);
    if (!owner && area !== session?.id) {
      go("town");
      world();
    } else drawHome(area === session?.id ? layout : owner.home);
  }
  // Animate beach water
if (area === "beach") {
  const frameIndex =
    Math.floor(t / beachWaveFrameDuration) %
    beachWaveFrames.length;

  const waveFrame = beachWaveFrames[frameIndex];

  if (waveFrame.complete && waveFrame.naturalWidth > 0) {
    ctx.drawImage(waveFrame, 0, 0, 1000, 600);
  }
}
// Display invisible walls when enabled
drawCollisionWalls();
// Draw unfinished collision polygon in any public area
if (
  collisionEditorAllowed &&
  collisionEditorActive &&
  Object.hasOwn(publicAreas, area) &&
  !currentShop
) {
  ctx.save();

  ctx.strokeStyle = "#00ff88";
  ctx.fillStyle = "#00ff88";
  ctx.lineWidth = 2;

  ctx.beginPath();

  collisionDraftPoints.forEach((point, index) => {
    if (index === 0) {
      ctx.moveTo(point.x, point.y);
    } else {
      ctx.lineTo(point.x, point.y);
    }
  });

  ctx.stroke();

  for (const point of collisionDraftPoints) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
// Draw players and beach foreground objects by depth
if (currentShop !== "clothing") {
  const visiblePlayers = players
    .filter(p => p.area === area)
    .map(p =>
      p.id === session?.id && me
        ? { ...p, x: me.x, y: me.y }
        : p
    );

  const renderObjects = visiblePlayers.map(player => ({
    y: player.y,
    draw: () => avatar(player)
  }));

  // Add the umbrella pole to the depth layers
  if (
    area === "beach" &&
    beachUmbrellaPoleImage.complete &&
    beachUmbrellaPoleImage.naturalWidth > 0
  ) {
renderObjects.push({
  y: 203,
      draw: () => {
        ctx.drawImage(
          beachUmbrellaPoleImage, 0, 0, 1000, 600
        );
      }
    });
  }

  // Draw everything in depth order
  renderObjects
    .sort((a, b) => a.y - b.y)
    .forEach(object => object.draw());

  // Draw the umbrella canopy above players
  if (
    area === "beach" &&
    beachUmbrellaImage.complete &&
    beachUmbrellaImage.naturalWidth > 0
  ) {
ctx.drawImage(beachUmbrellaImage, 0, 0, 1000, 600);
  }
}
  // Restore normal canvas coordinates after drawing the town
  if (useTownCamera) {
    ctx.restore();
  }
  // Draw enlarged, stationary player inside Cane's Threads
  if (currentShop === "clothing" && me && session) {
    ctx.save();

    // Move player slightly left and up
    ctx.translate(220, 420);

    const shopScale = 400 / 64;
    ctx.scale(shopScale, shopScale);

    // Force character to face right
    const direction = playerDirections.get(session.id) || {
      x: me.x,
      facingRight: true,
    };

    direction.facingRight = true;
    direction.x = me.x;
    playerDirections.set(session.id, direction);

    // Draw character
    avatar({
      ...me,
      ...saved,
      id: session.id,
      x: 0,
      y: 0,
    });

    ctx.restore();
  }

  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

let coins = 0;
// Automatically refresh the player's Cheese balance
let cheeseSyncInProgress = false;

setInterval(async () => {
  if (
    currentShop !== "clothing" ||
    !sessionStorage.getItem("cheeseAccountToken") ||
    cheeseSyncInProgress
  ) {
    return;
  }

  cheeseSyncInProgress = true;

  try {
    await syncCheeseBalance();
  } finally {
    cheeseSyncInProgress = false;
  }
}, 5000);
// Retrieve the registered player's balance from the server
async function syncCheeseBalance() {
  const token = sessionStorage.getItem("cheeseAccountToken");

  if (!token) return false;

  try {
    const result = await api("/account/cheese-balance", {
      token,
    });

    if (
      result.success &&
      sessionStorage.getItem("cheeseAccountToken") === token
    ) {
      coins = Number(result.cheese_balance);

      if (currentShop === "clothing") {
        $("shopCoins").textContent = coins;
      }

      return true;
    }
  } catch (error) {
    console.error("Cheese balance synchronization failed:", error);
  }

  return false;
}
// Retrieve the registered player's outfits from the server
async function syncOwnedClothes() {
  const token = sessionStorage.getItem("cheeseAccountToken");

  if (!token) return false;

  try {
    const result = await api("/account/owned-clothes", {
      token,
    });

    if (
      result.success &&
      Array.isArray(result.ownedClothes) &&
      sessionStorage.getItem("cheeseAccountToken") === token
    ) {
      ownedClothes = result.ownedClothes;
      return true;
    }
  } catch (error) {
    console.error("Wardrobe synchronization failed:", error);
  }

  return false;
}
let ownedClothes = [];
// Store purchased accessories
let ownedAccessories = [];

// Retrieve the registered player's accessories
async function syncOwnedAccessories() {
  const token = sessionStorage.getItem("cheeseAccountToken");

  ownedAccessories = [];

  if (!token) return false;

  try {
    const result = await api("/account/owned-accessories", {
      token,
    });

    if (
      result.success &&
      Array.isArray(result.ownedAccessories) &&
      sessionStorage.getItem("cheeseAccountToken") === token
    ) {
      ownedAccessories = result.ownedAccessories;
      return true;
    }
  } catch (error) {
    console.error("Accessory synchronization failed:", error);
  }

  return false;
}
let currentShop = null;

/* Shopping District camera */
let cameraZoom = 1;
const cameraMinZoom = 1;
const cameraMaxZoom = 2.5;
const cameraZoomStep = 0.15;

/* Zoom button controls */
document.getElementById("zoomIn").addEventListener("click", () => {
  if (currentShop === "clothing") return;

  cameraZoom = Math.min(
    cameraMaxZoom,
    Math.round((cameraZoom + cameraZoomStep) * 100) / 100,
  );
});

document.getElementById("zoomOut").addEventListener("click", () => {
  if (currentShop === "clothing") return;

  cameraZoom = Math.max(
    cameraMinZoom,
    Math.round((cameraZoom - cameraZoomStep) * 100) / 100,
  );
});

/* Reset Shopping District zoom */
document.getElementById("zoomReset").addEventListener("click", () => {
  if (!Object.hasOwn(publicAreas, area) || currentShop === "clothing") return;

  cameraZoom = 1;
});

/* Mouse-wheel zoom for Shopping District */
canvas.addEventListener(
  "wheel",
  (e) => {
    if (!Object.hasOwn(publicAreas, area) || currentShop === "clothing") return;

    e.preventDefault();

    const direction = e.deltaY < 0 ? 1 : -1;

    cameraZoom = Math.max(
      cameraMinZoom,
      Math.min(
        cameraMaxZoom,
        Math.round((cameraZoom + direction * cameraZoomStep) * 100) / 100,
      ),
    );
  },
  { passive: false },
);

/* Toggle in-game Room Chat */
const toggleChatButton = document.getElementById("toggleChat");
const gameChatPanel = document.getElementById("gameChatPanel");

toggleChatButton.onclick = () => {
  gameChatPanel.hidden = !gameChatPanel.hidden;

  toggleChatButton.textContent = "💬";
  toggleChatButton.title = gameChatPanel.hidden
    ? "Open Room Chat"
    : "Close Room Chat";
};

/* Automatically scale the entire Cheese Plaza interface */
function resizeCheesePlaza() {
  const wrapper = document.getElementById("gameScaleArea");
  const game = document.getElementById("gameLayout");

  if (!wrapper || !game) return;

  // Original game layout width
  const baseWidth = 1200;

  // Reset scaling before measuring
  game.style.transform = "none";
  game.style.transformOrigin = "top left";
  game.style.margin = "0";

  const baseHeight = game.scrollHeight;

  // Available browser space
  const availableWidth = wrapper.clientWidth;
  const availableHeight = Math.max(
    100,
    window.innerHeight - wrapper.getBoundingClientRect().top - 20,
  );

  // Scale proportionally without stretching
  const scale = Math.min(
    1,
    availableWidth / baseWidth,
    availableHeight / baseHeight,
  );

  game.style.transform = `scale(${scale})`;

  // Center the scaled interface
  game.style.marginLeft = `${Math.max(0, (availableWidth - baseWidth * scale) / 2)}px`;

  // Make wrapper match the visible scaled height
  wrapper.style.height = `${baseHeight * scale}px`;
}

// Scale when the game loads and when the window changes
window.addEventListener("load", resizeCheesePlaza);
window.addEventListener("resize", resizeCheesePlaza);
/* Handle Rat Society email verification links */
window.addEventListener("load", async () => {
  const url = new URL(window.location.href);
  const verificationToken = url.searchParams.get("verifyEmail");

  if (!verificationToken) return;

  // Remove the sensitive token from the browser address bar
  url.searchParams.delete("verifyEmail");
  window.history.replaceState({}, "", url.toString());

  try {
    const result = await api("/account/verify-email", {
      token: verificationToken,
    });

    alert(
      "🐭🧀 " +
        (result.message || "Email verified successfully! You can now log in."),
    );
  } catch (error) {
    console.error("Email verification failed:", error.message);

    alert(
      "🐭 Email verification failed. " +
        (error.message || "Your link may be invalid or expired."),
    );
  }
});

resizeCheesePlaza();

/* Cheese Plaza Session menu */
const roomButton = document.getElementById("roomButton");
const roomPanel = document.getElementById("roomPanel");
const roomCodeInput = document.getElementById("roomCodeInput");

/* Show Create Session when the Room Code changes */
const createRoomButton = document.getElementById("createRoomButton");

/* Remember existing rooms to prevent duplicate creation */
let existingRoomCodes = new Set(["PLAZA"]);

/* Create and join the selected room */
createRoomButton.onclick = () => {
  $("roomSave").click();
};

roomCodeInput.addEventListener("input", () => {
  const newRoom = roomCodeInput.value.trim().toUpperCase();
  const currentRoom = session?.room || $("room").value;

  createRoomButton.hidden =
    !newRoom ||
    newRoom === currentRoom.toUpperCase() ||
    existingRoomCodes.has(newRoom);

  /* Show a message when the entered room already exists */
  const roomCodeMessage = document.getElementById("roomCodeMessage");

  roomCodeMessage.hidden =
    !newRoom ||
    newRoom === currentRoom.toUpperCase() ||
    !existingRoomCodes.has(newRoom);
});

roomButton.onclick = async () => {
  roomCodeInput.value = $("room").value;
  createRoomButton.hidden = true;
  roomPanel.hidden = false;
  $("roomCodeMessage").hidden = true;

  const list = $("activeRoomsList");
  list.textContent = "Loading active rooms...";

  try {
    const result = await api("/rooms");

    // Remember which rooms already exist
    existingRoomCodes = new Set(result.rooms.map((room) => room.code));
    // Recheck the entered room after refreshing the list
    roomCodeInput.dispatchEvent(new Event("input"));

    // Update Create Session button visibility
    const enteredRoom = roomCodeInput.value.trim().toUpperCase();
    const currentRoom = session?.room || $("room").value;

    createRoomButton.hidden =
      !enteredRoom ||
      enteredRoom === currentRoom.toUpperCase() ||
      existingRoomCodes.has(enteredRoom);

    list.replaceChildren();

    if (result.rooms.length === 0) {
      list.textContent = "No active rooms.";
      return;
    }

    for (const room of result.rooms) {
      const item = document.createElement("div");
      item.className = "activeRoomItem";

      const info = document.createElement("span");
      info.textContent = `${room.code} — ${room.players} player(s)`;

      const joinButton = document.createElement("button");
      joinButton.type = "button";

      const isCurrentRoom = room.code === session?.room;

      joinButton.textContent = isCurrentRoom ? "Current Room" : "Join";
      joinButton.disabled = isCurrentRoom;

      joinButton.onclick = () => {
        roomCodeInput.value = room.code;
        $("roomSave").click();
      };

      item.append(info, joinButton);
      list.append(item);
    }
  } catch (error) {
    list.textContent = "Unable to load active rooms.";
    console.error(error);
  }
};

/* Refresh the Active Rooms list */
$("refreshRoomsButton").onclick = () => {
  roomButton.click();
};

$("roomCancel").onclick = () => {
  roomPanel.hidden = true;
};

/* Change Cheese Plaza room */
$("roomSave").onclick = async () => {
  const newRoom = $("roomCodeInput")
    .value.trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 20);

  if (!newRoom) {
    alert("Please enter a valid room code.");
    return;
  }

  /* Avoid rejoining the room we're already in */
  if (session && newRoom === session.room.toUpperCase()) {
    roomPanel.hidden = true;
    return;
  }

  // Save the selected room for the next join
  sessionStorage.setItem("cheeseSelectedRoom", newRoom);

  // Leave the current room and close its live connection
  if (session) {
    if (stream) {
      stream.close();
      stream = null;
    }

    try {
      await api("/leave");
    } catch (error) {
      console.error("Failed to leave previous room:", error);
      return;
    }
  }
  // Reset the previous multiplayer session
  session = null;
  players = [];
  me = null;

  // Set the new room code
  $("room").value = newRoom;

  // Close the Room window
  roomPanel.hidden = true;

  // Restore the Welcome screen if joining fails
  $("join").style.display = "";

  // Reuse the existing join functionality
  await $("enter").onclick();

  // Update the Active Rooms list after switching
  if (session && session.room === newRoom) {
    $("refreshRoomsButton").click();
  }
};

/* Cheese Plaza Settings window */
const settingsButton = document.getElementById("settingsButton");
const settingsPanel = document.getElementById("settingsPanel");

settingsButton.onclick = () => {
  roomPanel.hidden = true;
  settingsPanel.hidden = false;

  const isLoggedIn = Boolean(sessionStorage.getItem("cheeseAccountToken"));

  $("settingsAccountTitle").textContent = isLoggedIn
    ? "Account"
    : "Guest Account";

  $("settingsAccountDescription").textContent = isLoggedIn
    ? "Manage your Cheese Plaza account."
    : "Log in to save your progress and access your account.";

  $("settingsLogout").hidden = false;
  $("settingsLogout").textContent = isLoggedIn ? "Log Out" : "Login";
};

$("settingsCancel").onclick = () => {
  settingsPanel.hidden = true;
};

/* Handle Login or Logout from Settings */
$("settingsLogout").onclick = async () => {
  settingsPanel.hidden = true;

  const isLoggedIn = Boolean(sessionStorage.getItem("cheeseAccountToken"));

  if (isLoggedIn) {
    // Registered player: securely log out
    await $("logoutAccount").onclick();
  } else {
    // Guest player: open the existing Login window
    $("join").style.display = "";
    $("loginAccount").click();
  }
};
// Navigate between shop catalog pages
$("clothingPrev").onclick = () => {
  clothingPage--;
  renderClothingCatalog();
};

$("clothingNext").onclick = () => {
  clothingPage++;
  renderClothingCatalog();
};
