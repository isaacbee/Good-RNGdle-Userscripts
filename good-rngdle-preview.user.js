// ==UserScript==
// @name         Good RNGdle Number Preview
// @namespace    https://prod.kr/
// @version      2.1.0
// @description  Preview the cards' badges, EP, and rarity before choosing a number.
// @author       isaacbee
// @match        https://prod.kr/dle/2
// @run-at       document-idle
// @icon         https://prod.kr/images/icon/dle.png
// @license      GPL-3.0
// @grant        none
// ==/UserScript==

(() => {
    "use strict";

    // Avoid installing duplicate controls if the userscript runs more than once.
    if (window.__goodRngdlePreviewInstalled) return;
    window.__goodRngdlePreviewInstalled = true;

    const style = document.createElement("style");
    style.textContent = `
        #grng-preview {
            margin: 0px auto 40px;
            box-sizing: border-box;
            color: #fff;
            font: inherit;
            text-align: center;
        }
        #grng-preview[hidden] {
            display: none !important;
        }
        #grng-preview-toggle {
            padding: 8px 14px;
            border: 1px solid #fff;
            border-radius: 6px;
            background: transparent;
            color: #fff;
            cursor: pointer;
            font: inherit;
            margin: 10px 4px;
        }
        #grng-preview-toggle[hidden] {
            display: none !important;
        }
        #grng-preview-toggle:hover {
            filter: brightness(1.2);
        }
        #grng-preview-luck {
            color: #fff;
            font: inherit;
            margin: 0 8px;
            position: absolute;
            top: 20px;
        }
        #grng-preview-luck[hidden] {
            display: none !important;
        }
        #grng-preview-panel {
            display: flex;
            box-sizing: border-box;
            overflow: auto;
            text-align: left;
            align-items: stretch;
        }
        #grng-preview-panel[hidden] {
            display: none !important;
        }
        .grng-preview-card {
            box-sizing: border-box;
            width: 100%;
            min-width: 0;
            padding: 8px;
            border: 1px solid #fff;
            border-radius: 6px;
            background: rgba(0, 0, 0, 0.35);
            color: #fff;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
        }
        .grng-preview-card h2 {
            margin: 0 0 6px;
            font: inherit;
            font-weight: bold;
        }
        .grng-preview-card p {
            margin: 4px 0;
        }
        .grng-preview-card ul {
            margin: 4px 0;
            padding: 0;
            list-style: none;
        }
        .grng-preview-card li {
            margin: 1px;
            white-space: normal;
            overflow-wrap: anywhere;
            word-break: break-word;
        }
        .grng-preview-badge-new { border: 1px solid white; }
        .grng-preview-badge {
            background-color: #141416;
            border-color: none;
            color: color-mix(in oklab, var(--fgcolor) 75%, white);
            padding: 4px;
            border-radius: 4px;
        }
        .grng-preview-badge-Trash { --fgcolor: gray; }
        .grng-preview-badge-Common { --fgcolor: white; }
        .grng-preview-badge-Uncommon { --fgcolor: green; background-color: rgba(0, 128, 0, 0.25); }
        .grng-preview-badge-uncommon { --fgcolor: green; background-color: rgba(0, 128, 0, 0.25); }
        .grng-preview-badge-Rare { --fgcolor: blue; background-color: rgba(0, 0, 255, 0.25); }
        .grng-preview-badge-Epic { --fgcolor: purple; background-color: rgba(128, 0, 128, 0.25); }
        .grng-preview-badge-Unique { --fgcolor: orange; background-color: rgba(255, 128, 0, 0.25); }
        .grng-preview-badge-Mythic { --fgcolor: red; background-color: rgba(255, 0, 0, 0.25); }
        .grng-preview-badge-Legendary { --fgcolor: yellow; text-shadow: 0 0 1px black, 0 0 2px black, 0 0 4px black, 0 0 8px black; background-color: rgba(0, 0, 0, 0.25); }
        .grng-preview-badge-Unreal { --fgcolor: cyan; text-shadow: 0 0 1px blue, 0 0 2px blue, 0 0 4px blue, 0 0 8px blue; background-color: rgba(0, 0, 64, 0.5); }
        article > .grng-preview-card-bottom {
            flex: 0;
        }
        .grng-preview-card-bottom p {
            font-size: 0.6em;
            color: gray;
            margin: 8px 4px 4px;
        }
    `;
    document.head.append(style);
    document.documentElement.style.setProperty('overflow-y', 'auto', 'important');
    document.body.style.setProperty('overflow-y', 'auto', 'important');

    const luckStorageKey = "good-rngdle-preview:last-luck";
    function readStoredLuck() {
        try {
            const value = localStorage.getItem(luckStorageKey);
            if (value === null || value.trim() === "") return null;
            const luck = Number(value);
            return Number.isFinite(luck) ? luck : null;
        } catch (error) {
            console.error("[Good RNGdle Number Preview] Could not read stored luck from localStorage.", error);
            return null;
        }
    }
    let storedLuck = readStoredLuck();

    const previewRoot = document.createElement("section");
    previewRoot.id = "grng-preview";
    previewRoot.setAttribute("aria-label", "Candidate previews");

    const toggle = document.createElement("button");
    toggle.id = "grng-preview-toggle";
    toggle.type = "button";
    toggle.textContent = "Show info";
    toggle.setAttribute("aria-expanded", "false");

    const luckDisplay = document.createElement("span");
    luckDisplay.id = "grng-preview-luck";
    luckDisplay.hidden = true;

    const panel = document.createElement("div");
    panel.id = "grng-preview-panel";
    panel.hidden = true;
    panel.setAttribute("aria-live", "polite");

    previewRoot.hidden = true;
    toggle.hidden = true;
    let lastCandidates = [];
    let awaitingPreviewCards = false;
    let previewSuppressed = false;
    let restoreOpenPanelAfterReroll = false;

    previewRoot.append(panel);

    function updateLuckDisplay() {
        const text = storedLuck === null ? "" : `Roll Luck: ${storedLuck}`;
        if (luckDisplay.textContent !== text) {
            luckDisplay.textContent = text;
        }
        const hidden = panel.hidden || storedLuck === null;
        if (luckDisplay.hidden !== hidden) {
            luckDisplay.hidden = hidden;
        }
    }

    function reserveToggleSpace() {
        toggle.hidden = false;
        toggle.style.visibility = "hidden";
        toggle.setAttribute("aria-hidden", "true");
        toggle.tabIndex = -1;
    }

    function revealToggle() {
        toggle.style.visibility = "";
        toggle.removeAttribute("aria-hidden");
        toggle.removeAttribute("tabindex");
    }

    function reservePreviewSpace() {
        if (!awaitingPreviewCards || previewSuppressed) return;
        const cards = document.querySelector("#cards-container .card-outer");
        if (!cards) return;

        previewRoot.hidden = false;
        panel.hidden = true;
        updateLuckDisplay();
        reserveToggleSpace();
    }

    // Collapse the details.
    function hidePreviewInfo() {
        panel.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
        toggle.textContent = "Show info";
        updateLuckDisplay();
    }

    // Toggle the numbers' details.
    toggle.addEventListener("click", () => {
        panel.hidden = !panel.hidden;
        toggle.setAttribute("aria-expanded", String(!panel.hidden));
        toggle.textContent = panel.hidden ? "Show info" : "Hide info";
        updateLuckDisplay();
    });

    function fadeToggleIn() {
        const opacityTransition = toggle.getAnimations()
            .find(animation => animation.transitionProperty === "opacity" && animation.playState === "running");
        if (opacityTransition) {
            revealToggle();
            toggle.hidden = false;
            return;
        }

        toggle.style.transition = "";
        toggle.style.opacity = "0";
        revealToggle();
        toggle.hidden = false;
        if (typeof window.transition === "function") {
            window.transition(toggle, { opacity: [0, 1] }, 2000);
        } else {
            toggle.style.transition = "opacity 2s";
            toggle.style.opacity = "1";
        }
    }

    function syncToggleFade(button) {
        if (button.style.opacity === "0") {
            reserveToggleSpace();
            return;
        }

        const opacityTransition = button.getAnimations()
            .find(animation => animation.transitionProperty === "opacity" && animation.playState === "running");
        if (!opacityTransition) {
            fadeToggleIn();
            return;
        }

        const timing = opacityTransition.effect.getTiming();
        const duration = typeof timing.duration === "number" ? timing.duration : 0;
        const elapsed = Number(opacityTransition.currentTime ?? 0);
        const remaining = Math.max(0, duration - elapsed);
        const opacity = getComputedStyle(button).opacity;
        toggle.style.transition = "";
        toggle.style.opacity = opacity;
        revealToggle();
        toggle.hidden = false;

        if (remaining > 0 && typeof window.transition === "function") {
            window.transition(toggle, { opacity: [opacity, 1] }, remaining);
        } else {
            fadeToggleIn();
        }
    }

    const watchedRerollButtons = new WeakSet();

    function watchRerollFade(button) {
        if (watchedRerollButtons.has(button)) return;
        watchedRerollButtons.add(button);
        button.addEventListener("transitionrun", event => {
            if (event.propertyName === "opacity" && button.style.opacity === "1" && lastCandidates.length > 0 && !previewRoot.hidden) {
                syncToggleFade(button);
            }
        });
    }

    function findRerollButton() {
        return [...document.querySelectorAll("button")]
            .find(button => button.textContent.trim().toLowerCase() === "change fate");
    }

    // Keep the preview panel below the cards and the toggle beside Change Fate when present.
    function installPreviewUI() {
        const adjacentButton = findRerollButton();
        const main = document.querySelector("#layer-main");
        if (!main) return false;
        const cardsRow = document.querySelector("#cards-container")?.closest(".hlist");
        const rerollRow = adjacentButton?.closest(".hlist");
        const anchorRow = rerollRow?.parentElement === main ? rerollRow : cardsRow;
        if (anchorRow?.parentElement === main) {
            if (previewRoot.parentElement !== main || previewRoot.previousElementSibling !== anchorRow) {
                main.insertBefore(previewRoot, anchorRow.nextSibling);
            }
        } else if (previewRoot.parentElement !== main) {
            main.append(previewRoot);
        }

        if (adjacentButton) {
            const needsPlacement = toggle.parentElement !== adjacentButton.parentElement ||
                toggle.previousElementSibling !== adjacentButton;
            if (needsPlacement) {
                adjacentButton.insertAdjacentElement("afterend", toggle);
            }
            if (luckDisplay.parentElement !== toggle.parentElement || luckDisplay.previousElementSibling !== toggle) {
                toggle.insertAdjacentElement("afterend", luckDisplay);
            }
            watchRerollFade(adjacentButton);
            if (needsPlacement && lastCandidates.length > 0 && !previewRoot.hidden) {
                syncToggleFade(adjacentButton);
            }
        } else {
            const needsPlacement = toggle.parentElement !== previewRoot ||
                toggle.nextElementSibling !== luckDisplay ||
                luckDisplay.nextElementSibling !== panel;
            if (needsPlacement) {
                previewRoot.insertBefore(toggle, panel);
            }
            if (luckDisplay.parentElement !== previewRoot || luckDisplay.previousElementSibling !== toggle) {
                previewRoot.insertBefore(luckDisplay, panel);
            }
            if (needsPlacement && lastCandidates.length > 0 && !previewRoot.hidden) {
                fadeToggleIn();
            }
        }
        return true;
    }

    // Match each details card's width, spacing, and horizontal position to its game card.
    function alignPreviewCards(candidates) {
        const cardsContainer = document.querySelector("#cards-container");
        const inner = cardsContainer?.parentElement;
        if (!inner || candidates.length === 0) return;

        const cards = [...inner.querySelectorAll(".card-outer .card")];
        if (cards.length === 0) return;

        const innerRect = inner.getBoundingClientRect();
        const firstRect = cards[0].getBoundingClientRect();
        const lastRect = cards[cards.length - 1].getBoundingClientRect();
        if (innerRect.width === 0 || firstRect.width === 0) return;

        previewRoot.style.width = `${innerRect.width}px`;
        previewRoot.style.transform = "none";
        const previewLeft = previewRoot.getBoundingClientRect().left;
        previewRoot.style.transform = `translateX(${innerRect.left - previewLeft}px)`;
        panel.style.paddingLeft = `${Math.max(0, firstRect.left - innerRect.left)}px`;
        panel.style.paddingRight = `${Math.max(0, innerRect.right - lastRect.right)}px`;
        panel.style.columnGap = "0";

        const previewCards = [...panel.querySelectorAll(".grng-preview-card")];
        cards.forEach((gameCard, index) => {
            const rect = gameCard.getBoundingClientRect();
            const nextRect = cards[index + 1]?.getBoundingClientRect();
            const gap = nextRect ? Math.max(0, nextRect.left - rect.right) : 0;
            const previewCard = previewCards[index];
            if (!previewCard) return;
            previewCard.style.width = `${rect.width}px`;
            previewCard.style.flex = `0 0 ${rect.width}px`;
            previewCard.style.marginRight = `${gap}px`;
            const badgeList = previewCard.querySelector("ul");
            if (badgeList) {
                const fontSize = Math.min(14, Math.max(8, rect.width * 0.070));
                badgeList.style.fontSize = `${fontSize}px`;
            }
        });
    }

    // Build the preview cards from card data.
    function renderCandidates(candidates) {
        lastCandidates = candidates;
        awaitingPreviewCards = false;
        previewSuppressed = false;
        console.log(`[Good RNGdle Number Preview] Rendering candidates:`, candidates);
        panel.replaceChildren();

        candidates.forEach((candidate, index) => {
            const card = document.createElement("article");
            card.className = "grng-preview-card";

            const rarityData = typeof data.RARITY === "undefined" ? {} : data.RARITY;
            const badgeData = typeof data.BADGES === "undefined" ? {} : data.BADGES;

            // Determine the rarity name and color for the card.
            const rarityName = typeof window.get_rarity_from_ep === "function"
                    ? window.get_rarity_from_ep(candidate.ep)
                    : "Unknown";
            const rarityColor = rarityData[rarityName]?.discord_color;

            const topSection = document.createElement("div");

            // Create the EP section for the card: EP value with rarity color and info about hidden rarity.
            const ep = document.createElement("p");
            const epValue = candidate.ep;
            ep.textContent = `${typeof epValue === "number" && Number.isFinite(epValue)
                ? new Intl.NumberFormat().format(epValue)
                : "∞"} EP${!(candidate.appearant_rarity == null || candidate.appearant_rarity == candidate.rarity) ? " (hidden)" : ""}`;
            if (typeof rarityColor === "number") {
                ep.style.color = `color-mix(in oklab, #${rarityColor.toString(16).padStart(6, "0")} 75%, white)`;
            }
            topSection.append(ep);

            // Create the badges section for the card: number of badges and a list of badges with their rarity and color.
            const rarityNames = Object.keys(rarityData);
            const badges = Object.keys(candidate.badges ?? {}).map(name => {
                const badgeInfo = badgeData[name];
                const rarity = badgeInfo
                    ? window.get_rarity_from_eep(badgeInfo.eep)
                    : "Unknown";
                const rarityInfo = rarityData[rarity];
                return {
                    name,
                    rarity,
                    rarityIndex: rarityNames.indexOf(rarity),
                    eep: badgeInfo?.eep ?? 0,
                    color: typeof rarityInfo?.discord_color === "number"
                        ? `#${rarityInfo.discord_color.toString(16).padStart(6, "0")}`
                        : "#fff",
                    isNew: data.me ? !Object.keys(data.me.user.stat.badges.ever).includes(name) : false
                };
            }).sort((a, b) =>
                b.rarityIndex - a.rarityIndex ||
                b.eep - a.eep ||
                a.name.localeCompare(b.name)
            );
            console.log(`[Good RNGdle Number Preview] Badges for number ${candidate.number}:`, badges);
            const badgeHeading = document.createElement("p");
            const newBadgeCount = badges.filter(b => b.isNew).length;
            if (newBadgeCount > 0) {
                badgeHeading.textContent = `${badges.length} Badges (${newBadgeCount} new):`;
            } else {
                badgeHeading.textContent = `${badges.length} Badges:`;
            }
            badgeHeading.style.fontSize = "0.8em";
            badgeHeading.style.color = "#fff";
            topSection.append(badgeHeading);

            if (badges.length === 0) {
                const none = document.createElement("p");
                none.textContent = "No badges";
                topSection.append(none);
            } else {
                const list = document.createElement("ul");
                for (const badge of badges) {
                    const item = document.createElement("li");
                    item.textContent = badge.name;
                    item.classList.add(`grng-preview-badge-${badge.rarity}`);
                    item.classList.add(`grng-preview-badge`);
                    if (badge.isNew) {
                        item.classList.add(`grng-preview-badge-new`);
                    }
                    list.append(item);
                }
                topSection.append(list);
            }

            card.append(topSection);

            const bottomSection = document.createElement("div");
            bottomSection.classList.add("grng-preview-card-bottom");

            const timeDisplay = document.createElement("p");
            const candidateDate = new Date(candidate.rolled_at);
            timeDisplay.textContent = `Timestamp: ${candidateDate.toISOString()}`;
            
            bottomSection.append(timeDisplay);

            card.append(bottomSection);
            panel.append(card);
        });

        if (restoreOpenPanelAfterReroll && candidates.length > 0) {
            panel.hidden = false;
            toggle.setAttribute("aria-expanded", "true");
            toggle.textContent = "Hide info";
            updateLuckDisplay();
        } else {
            hidePreviewInfo();
        }
        restoreOpenPanelAfterReroll = false;

        previewRoot.hidden = candidates.length === 0;
        const rerollButton = findRerollButton();
        if (candidates.length === 0) {
            toggle.hidden = true;
            toggle.style.transition = "";
            toggle.style.opacity = "";
            revealToggle();
        } else if (rerollButton) {
            watchRerollFade(rerollButton);
            syncToggleFade(rerollButton);
        } else {
            fadeToggleIn();
        }
        alignPreviewCards(candidates);
    }

    function getCurrentCandidates() {
        if (typeof state !== "undefined" && state != null && Array.isArray(state.cards)) {
            console.log(`[Good RNGdle Number Preview] Retrieved current candidates from state:`, state.cards);
            return state.cards;
        }
        return null;
    }

    let startupStateTimer;
    function restoreCurrentCandidates() {
        const candidates = getCurrentCandidates();
        if (!candidates?.length) return false;
        clearInterval(startupStateTimer);
        startupStateTimer = undefined;
        renderCandidates(candidates);
        return true;
    }

    if (!restoreCurrentCandidates()) {
        let attempts = 0;
        startupStateTimer = setInterval(() => {
            attempts += 1;
            if (restoreCurrentCandidates() || attempts >= 50) {
                clearInterval(startupStateTimer);
                startupStateTimer = undefined;
            }
        }, 100);
    }

    // Recalculate widths after viewport changes or when the game's cards are recreated.
    window.addEventListener("resize", () => alignPreviewCards(lastCandidates));
    const layoutObserver = new MutationObserver(() => {
        installPreviewUI();
        reservePreviewSpace();
        alignPreviewCards(lastCandidates);
    });
    layoutObserver.observe(document.documentElement, { childList: true, subtree: true });
    installPreviewUI();

    const originalSend = window.send;
    if (typeof originalSend !== "function") {
        console.error("[Good RNGdle Number Preview] Could not find the game's send() function.");
        return;
    }

    let previewTimer;
    let latestRequest = 0;

    function storeLuck(response) {
        const luck = response?.luck;
        if (response?.error || typeof luck !== "number" || !Number.isFinite(luck)) return;

        storedLuck = luck;
        try {
            localStorage.setItem(luckStorageKey, String(luck));
        } catch (error) {
            console.error("[Good RNGdle Number Preview] Could not store luck in localStorage.", error);
        }
        updateLuckDisplay();
    }

    // Hide the preview before the card's inline click handler starts its animation.
    document.addEventListener("click", event => {
        const target = event.target;
        if (!(target instanceof Element) ||
            !target.closest("#cards-container .card-outer .card.clickable")) {
            return;
        }
        latestRequest += 1;
        awaitingPreviewCards = false;
        previewSuppressed = true;
        restoreOpenPanelAfterReroll = false;
        clearTimeout(previewTimer);
        previewRoot.hidden = true;
        toggle.hidden = true;
        hidePreviewInfo();
    }, true);

    // Observe the game's existing roll responses.
    window.send = async function (...args) {
        const action = args[0];
        console.log(`[Good RNGdle Number Preview] Intercepted send() with action: ${action}`);
        if (action === "pull" || action === "reroll" || action === "select") {
            clearInterval(startupStateTimer);
            startupStateTimer = undefined;
            latestRequest += 1;
            awaitingPreviewCards = false;
            previewSuppressed = action === "select";
            clearTimeout(previewTimer);
            previewRoot.hidden = true;
            toggle.hidden = true;
            restoreOpenPanelAfterReroll = action === "reroll" && !panel.hidden;
            if (action === "reroll") {
                panel.hidden = true;
                updateLuckDisplay();
            }
            else hidePreviewInfo();
        }
        const requestId = latestRequest;
        const response = await originalSend.apply(this, args);

        console.log(`[Good RNGdle Number Preview] Received response from original send():`, response);
        /*
        example response structure:
        {"status": "success","hidden_badges": {},"hidden_rarities": {},"unknown_cards": {},"luck": 3,"state": {"config": {"enchant": null,"ascension": 0},"cards": [...]}}
        */

        if ((action === "pull" || action === "reroll") && requestId === latestRequest) {
            storeLuck(response);
            const candidates = Array.isArray(response?.state?.cards) ? response.state.cards : null;
            console.log(`[Good RNGdle Number Preview] Current candidates from response:`, candidates);
            if (candidates) {
                awaitingPreviewCards = true;
                previewSuppressed = false;
                const delay = action === "pull" ? 1000 : 500;

                // Schedule the preview rendering after a delay.
                previewTimer = setTimeout(() => {
                    if (requestId === latestRequest) renderCandidates(candidates);
                }, delay);
            }
        }
        return response;
    };
})();
