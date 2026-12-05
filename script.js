(() => {
  const cartKey = "bun-bloom-cart";
  const products = [...document.querySelectorAll(".product-card")];
  const cart = new Map();
  const cartDrawer = document.querySelector(".cart-drawer");
  const drawerBackdrop = document.querySelector(".drawer-backdrop");
  const modalBackdrop = document.querySelector(".modal-backdrop");
  const cartItems = document.querySelector(".cart-items");
  const cartEmpty = document.querySelector(".cart-empty");
  const cartCount = document.querySelector(".cart-count");
  const cartTotal = document.querySelector(".cart-total strong");
  const deliveryNote = document.querySelector(".delivery-note");
  const checkoutButton = document.querySelector(".checkout-button");
  const checkoutForm = document.querySelector(".checkout-form");
  const formMessage = document.querySelector(".form-message");
  const toast = document.querySelector(".toast");
  let toastTimer;

  const formatPrice = (value) => `${value.toFixed(0)} DT`;
  const getProducts = () => new Map(products.map((card) => [
    card.dataset.id,
    { id: card.dataset.id, name: card.dataset.name, price: Number(card.dataset.price) }
  ]));

  function saveCart() {
    try {
      sessionStorage.setItem(cartKey, JSON.stringify([...cart.entries()]));
    } catch (error) {
      showToast("Le panier ne peut pas être sauvegardé sur cet appareil.");
    }
  }

  function renderCart() {
    const count = [...cart.values()].reduce((sum, item) => sum + item.quantity, 0);
    const total = [...cart.values()].reduce((sum, item) => sum + item.price * item.quantity, 0);
    cartCount.textContent = String(count);
    cartItems.replaceChildren();
    cartEmpty.classList.toggle("visible", count === 0);
    cartItems.hidden = count === 0;
    checkoutButton.disabled = count === 0;
    cartTotal.textContent = formatPrice(total);
    deliveryNote.textContent = total === 0 ? "" : total >= 45 ? "Livraison offerte pour votre commande ✨" : `Livraison à 5 DT · encore ${formatPrice(45 - total)} pour l’offrir`;

    for (const [id, item] of cart) {
      const line = document.createElement("div");
      line.className = "cart-line";
      const details = document.createElement("div");
      const name = document.createElement("h3");
      name.textContent = item.name;
      const price = document.createElement("p");
      price.textContent = `${formatPrice(item.price)} · ${formatPrice(item.price * item.quantity)}`;
      details.append(name, price);
      const controls = document.createElement("div");
      controls.className = "quantity-control";
      const minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "−";
      minus.setAttribute("aria-label", `Retirer un ${item.name}`);
      minus.addEventListener("click", () => changeQuantity(id, -1));
      const quantity = document.createElement("span");
      quantity.textContent = String(item.quantity);
      quantity.setAttribute("aria-label", "Quantité");
      const plus = document.createElement("button");
      plus.type = "button";
      plus.textContent = "+";
      plus.setAttribute("aria-label", `Ajouter un ${item.name}`);
      plus.addEventListener("click", () => changeQuantity(id, 1));
      controls.append(minus, quantity, plus);
      line.append(details, controls);
      cartItems.append(line);
    }
    saveCart();
  }

  function changeQuantity(id, amount) {
    const item = cart.get(id);
    if (!item) return;
    item.quantity += amount;
    if (item.quantity <= 0) cart.delete(id);
    renderCart();
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 2500);
  }

  function setDrawer(open) {
    cartDrawer.classList.toggle("open", open);
    cartDrawer.setAttribute("aria-hidden", String(!open));
    drawerBackdrop.hidden = !open;
    document.body.classList.toggle("no-scroll", open);
    if (open) document.querySelector(".close-cart").focus();
  }

  function setModal(open) {
    modalBackdrop.hidden = !open;
    document.body.classList.toggle("no-scroll", open || cartDrawer.classList.contains("open"));
    if (open) {
      formMessage.textContent = "";
      document.querySelector(".checkout-summary").textContent =
        `${[...cart.values()].reduce((sum, item) => sum + item.quantity, 0)} article(s) · ${cartTotal.textContent}${[...cart.values()].reduce((sum, item) => sum + item.price * item.quantity, 0) < 45 ? " · livraison 5 DT" : " · livraison offerte"}`;
      document.querySelector(".checkout-form [name=name]").focus();
    }
  }

  document.querySelectorAll(".add-button").forEach((button) => {
    button.addEventListener("click", () => {
      const card = button.closest(".product-card");
      const id = card.dataset.id;
      const existing = cart.get(id);
      cart.set(id, existing
        ? { ...existing, quantity: existing.quantity + 1 }
        : { ...getProducts().get(id), quantity: 1 });
      renderCart();
      showToast(`${card.dataset.name} ajouté au panier ☕`);
    });
  });

  document.querySelectorAll(".category-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelector(".category-tab.active")?.classList.remove("active");
      tab.classList.add("active");
      products.forEach((card) => {
        card.hidden = tab.dataset.filter !== "all" && card.dataset.category !== tab.dataset.filter;
      });
    });
  });

  document.querySelector(".cart-button").addEventListener("click", () => setDrawer(true));
  document.querySelector(".close-cart").addEventListener("click", () => setDrawer(false));
  drawerBackdrop.addEventListener("click", () => setDrawer(false));
  document.querySelector(".continue-shopping").addEventListener("click", () => setDrawer(false));
  checkoutButton.addEventListener("click", () => {
    setDrawer(false);
    setModal(true);
  });
  document.querySelector(".close-modal").addEventListener("click", () => setModal(false));
  modalBackdrop.addEventListener("click", (event) => {
    if (event.target === modalBackdrop) setModal(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      setDrawer(false);
      setModal(false);
    }
  });

  const menuToggle = document.querySelector(".menu-toggle");
  const mainNav = document.querySelector(".main-nav");
  menuToggle.addEventListener("click", () => {
    const open = mainNav.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
  });
  mainNav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
    mainNav.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
  }));

  checkoutForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!checkoutForm.reportValidity()) return;
    const submitButton = document.querySelector(".submit-order");
    submitButton.disabled = true;
    formMessage.textContent = "Envoi de votre commande...";
    formMessage.style.color = "#746b61";
    const formData = new FormData(checkoutForm);
    const order = {
      name: String(formData.get("name") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      address: String(formData.get("address") ?? ""),
      notes: String(formData.get("notes") ?? ""),
      website: String(formData.get("website") ?? ""),
      items: [...cart.values()].map(({ id, quantity }) => ({ id, quantity }))
    };
    try {
      const response = await fetch("order.php", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(order)
      });
      const result = await response.json();
      if (!response.ok) {
        formMessage.style.color = "#9d3e2e";
        formMessage.textContent = typeof result.error === "string"
          ? result.error
          : "Impossible d’envoyer la commande.";
        return;
      }
      cart.clear();
      renderCart();
      checkoutForm.reset();
      setModal(false);
      showToast(`Commande ${result.orderId} confirmée — merci !`);
    } catch (error) {
      formMessage.style.color = "#9d3e2e";
      formMessage.textContent = error.message || "Une erreur est survenue. Réessayez dans un instant.";
    } finally {
      submitButton.disabled = false;
    }
  });

  try {
    const saved = JSON.parse(sessionStorage.getItem(cartKey) || "[]");
    const catalog = getProducts();
    for (const [id, quantity] of saved) {
      const product = catalog.get(id);
      if (product && Number.isInteger(quantity) && quantity > 0 && quantity < 100) {
        cart.set(id, { ...product, quantity });
      }
    }
  } catch {}
  renderCart();
})();
