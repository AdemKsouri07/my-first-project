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
  const accountBackdrop = document.querySelector(".account-backdrop");
  const accountButton = document.querySelector(".account-button");
  const accountForms = document.querySelector(".account-forms");
  const accountProfile = document.querySelector(".account-profile");
  let currentUser = null;
  let pendingCheckout = false;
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

  function setAccount(open) {
    accountBackdrop.hidden = !open;
    document.body.classList.toggle(
      "no-scroll",
      open || modalBackdrop.hidden === false || cartDrawer.classList.contains("open")
    );
    if (open) document.querySelector(".close-account").focus();
  }

  function showAuthTab(tabName) {
    document.querySelectorAll(".auth-tab").forEach((tab) => {
      const active = tab.dataset.authTab === tabName;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll(".auth-form").forEach((form) => {
      form.hidden = form.dataset.authForm !== tabName;
      form.querySelector(".auth-message").textContent = "";
    });
  }

  function renderAccount() {
    const signedIn = currentUser !== null;
    accountForms.hidden = signedIn;
    accountProfile.hidden = !signedIn;
    accountButton.textContent = signedIn ? "Mon compte" : "Connexion";
    if (signedIn) {
      document.querySelector(".account-welcome").textContent =
        `Bonjour ${currentUser.name} · ${currentUser.email}`;
    }
  }

  async function loadOrders() {
    if (!currentUser) return;
    const response = await fetch("auth.php?action=orders", {
      headers: { "Accept": "application/json" }
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Impossible de charger vos commandes.");

    const orderList = document.querySelector(".order-list");
    orderList.replaceChildren();
    if (result.orders.length === 0) {
      const empty = document.createElement("p");
      empty.className = "orders-empty";
      empty.textContent = "Vos commandes apparaîtront ici après votre premier achat.";
      orderList.append(empty);
      return;
    }

    const statusLabels = {
      pending: "Reçue",
      confirmed: "Confirmée",
      preparing: "En préparation",
      ready: "Prête",
      delivered: "Livrée",
      cancelled: "Annulée"
    };
    for (const order of result.orders) {
      const card = document.createElement("article");
      card.className = "order-card";
      const header = document.createElement("div");
      header.className = "order-card-heading";
      const orderId = document.createElement("strong");
      orderId.textContent = order.orderId;
      const status = document.createElement("span");
      status.className = "order-status";
      status.textContent = statusLabels[order.status] || "Reçue";
      header.append(orderId, status);
      const date = document.createElement("p");
      date.className = "order-date";
      const parsedDate = new Date(order.createdAt);
      date.textContent = Number.isNaN(parsedDate.getTime())
        ? order.createdAt
        : new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(parsedDate);
      const items = document.createElement("p");
      items.className = "order-items-summary";
      items.textContent = order.items.map((item) => `${item.quantity} × ${item.name}`).join(" · ");
      const total = document.createElement("p");
      total.className = "order-total";
      total.textContent = `Total : ${formatPrice(order.total)}`;
      card.append(header, date, items, total);
      orderList.append(card);
    }
  }

  async function loadAccount() {
    try {
      const response = await fetch("auth.php?action=me", {
        headers: { "Accept": "application/json" }
      });
      const result = await response.json();
      currentUser = response.ok ? result.user : null;
      renderAccount();
      if (currentUser) await loadOrders();
    } catch (error) {
      showToast(error.message || "Impossible de charger votre compte.");
    }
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
    document.body.classList.toggle(
      "no-scroll",
      open || modalBackdrop.hidden === false || accountBackdrop.hidden === false
    );
    if (open) document.querySelector(".close-cart").focus();
  }

  function setModal(open) {
    modalBackdrop.hidden = !open;
    document.body.classList.toggle(
      "no-scroll",
      open || cartDrawer.classList.contains("open") || accountBackdrop.hidden === false
    );
    if (open) {
      formMessage.textContent = "";
      document.querySelector(".checkout-summary").textContent =
        `${[...cart.values()].reduce((sum, item) => sum + item.quantity, 0)} article(s) · ${cartTotal.textContent}${[...cart.values()].reduce((sum, item) => sum + item.price * item.quantity, 0) < 45 ? " · livraison 5 DT" : " · livraison offerte"}`;
      document.querySelector(".delivery-address").textContent =
        `Livraison pour ${currentUser.name} · ${currentUser.phone} · ${currentUser.address}`;
      document.querySelector(".checkout-form [name=notes]").focus();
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
    if (!currentUser) {
      pendingCheckout = true;
      showAuthTab("login");
      setAccount(true);
      return;
    }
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
      setAccount(false);
    }
  });

  accountButton.addEventListener("click", () => {
    if (!currentUser) showAuthTab("login");
    setAccount(true);
  });
  document.querySelector(".close-account").addEventListener("click", () => setAccount(false));
  accountBackdrop.addEventListener("click", (event) => {
    if (event.target === accountBackdrop) setAccount(false);
  });
  document.querySelectorAll(".auth-tab").forEach((tab) => {
    tab.addEventListener("click", () => showAuthTab(tab.dataset.authTab));
  });
  document.querySelectorAll(".auth-form").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const submitButton = form.querySelector('button[type="submit"]');
      const message = form.querySelector(".auth-message");
      submitButton.disabled = true;
      message.textContent = "Connexion en cours...";
      try {
        const values = Object.fromEntries(new FormData(form).entries());
        const response = await fetch(`auth.php?action=${form.dataset.authForm}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify(values)
        });
        const result = await response.json();
        if (!response.ok) {
          message.textContent = result.error || "Impossible de traiter votre demande.";
          return;
        }
        currentUser = result.user;
        renderAccount();
        try {
          await loadOrders();
        } catch (error) {
          showToast(error.message || "Impossible de charger vos commandes.");
        }
        form.reset();
        setAccount(false);
        showToast(`Bienvenue ${currentUser.name} !`);
        if (pendingCheckout) {
          pendingCheckout = false;
          setModal(true);
        }
      } catch (error) {
        message.textContent = error.message || "Une erreur est survenue. Réessayez.";
      } finally {
        submitButton.disabled = false;
      }
    });
  });
  document.querySelector(".logout-button").addEventListener("click", async () => {
    try {
      const response = await fetch("auth.php?action=logout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: "{}"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "La déconnexion a échoué.");
      currentUser = null;
      pendingCheckout = false;
      renderAccount();
      showAuthTab("login");
      setAccount(false);
      showToast("Vous êtes déconnecté.");
    } catch (error) {
      showToast(error.message || "La déconnexion a échoué.");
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
        if (response.status === 401) {
          currentUser = null;
          renderAccount();
          setModal(false);
          pendingCheckout = true;
          showAuthTab("login");
          setAccount(true);
        }
        return;
      }
      cart.clear();
      renderCart();
      checkoutForm.reset();
      setModal(false);
      showToast(`Commande ${result.orderId} confirmée — merci !`);
      loadOrders().catch((error) => showToast(error.message || "Impossible de charger vos commandes."));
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
  loadAccount();
})();
