// ==UserScript==
// @name         Good RNGdle Number Preview
// @namespace    https://prod.kr/
// @version      2.1.2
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

    const CARD_MARGIN = 30;
    const DEFAULT_CARD_DIMENSION = [220, 340];
    const CARD_VERTICAL_RESERVE = 160;
    const NEW_BADGE_STAR_PATH = "M512 800l-218.688 114.944a41.6 41.6 0 0 1-60.288-43.776l41.792-243.52-176.96-172.416a41.6 41.6 0 0 1 23.04-70.912l244.48-35.52L474.688 127.36a41.6 41.6 0 0 1 74.56 0l109.376 221.504 244.48 35.52a41.6 41.6 0 0 1 23.04 70.912l-176.96 172.416 41.792 243.52a41.6 41.6 0 0 1-60.352 43.776L512 800z";
    const LUCK_STORAGE_KEY = "good-rngdle-preview:last-luck";
    
    let lastCandidates = [];
    let awaitingPreviewCards = false;
    let previewSuppressed = false;
    let restoreOpenPanelAfterReroll = false;
    let previewTimer;
    let candidateMetadataTimer;
    let alignmentFrame;
    let latestRequest = 0;
    let startupStateTimer;
    let storedLuck = null;

    const style = document.createElement("style");
    style.textContent = `
        html, body {
            overflow-y: auto !important;
        }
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
        #grng-preview-toggle.grng-preview-toggle-reserved {
            visibility: hidden;
        }
        #grng-preview-toggle:hover {
            filter: brightness(1.2);
        }
        #grng-preview-luck {
            color: #fff;
            font: inherit;
            margin: 0 8px;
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
        .grng-preview-card p {
            margin: 4px 0;
        }
        .grng-preview-badge-heading {
            font-size: 0.8em;
            color: #fff;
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
        .grng-preview-badge-new {
            position: relative;
            border: 1px solid white;
        }
        .grng-preview-badge-new-star {
            position: absolute;
            top: -0.5em;
            left: -0.5em;
            display: block;
            width: 1.1em;
            height: 1.1em;
            fill: yellow;
            stroke: black;
            stroke-width: 64;
            z-index: 1;
            pointer-events: none;
            animation: grng-preview-new-star-rotate 3s linear infinite;
            animation-delay: var(--delay, 0s);
        }
        .grng-preview-badge-new-star svg {
            display: block;
            width: 100%;
            height: 100%;
        }
        @keyframes grng-preview-new-star-rotate {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
        }
        .grng-preview-badge {
            background-color: #141416;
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
            font-size: 0.67em;
            color: gray;
            margin: 8px 0px 4px;
        }
    `;
    document.head.append(style);

    /* -------------------- Roll Luck -------------------- */

    // Luck is briefly available to the client after a pull or reroll, so we store it in localStorage to persist it across page reloads.
    function readStoredLuck() {
        try {
            const value = localStorage.getItem(LUCK_STORAGE_KEY);
            if (value === null || value.trim() === "") return null;
            const luck = Number(value);
            return Number.isFinite(luck) ? luck : null;
        } catch (error) {
            console.error("[Good RNGdle Number Preview] Could not read stored luck from localStorage.", error);
            return null;
        }
    }
    function storeLuck(response) {
        const luck = response?.luck;
        if (response?.error || typeof luck !== "number" || !Number.isFinite(luck)) return;

        storedLuck = luck;
        try {
            localStorage.setItem(LUCK_STORAGE_KEY, String(luck));
        } catch (error) {
            console.error("[Good RNGdle Number Preview] Could not store luck in localStorage.", error);
        }
    }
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

    /* -------------------- Base Elements -------------------- */

    const previewRoot = document.createElement("section");
    previewRoot.id = "grng-preview";
    previewRoot.setAttribute("aria-label", "Candidate previews");
    previewRoot.hidden = true;

    const panel = document.createElement("div");
    panel.id = "grng-preview-panel";
    panel.hidden = true;
    panel.setAttribute("aria-live", "polite");

    const toggle = document.createElement("button");
    toggle.id = "grng-preview-toggle";
    toggle.type = "button";
    toggle.textContent = "Show info";
    toggle.setAttribute("aria-expanded", "false");
    toggle.hidden = true;

    function setPreviewInfoVisible(visible) {
        panel.hidden = !visible;
        toggle.setAttribute("aria-expanded", String(visible));
        toggle.textContent = visible ? "Hide info" : "Show info";
        updateLuckDisplay();
    }

    toggle.addEventListener("click", () => {
        setPreviewInfoVisible(panel.hidden);
    });

    function reserveToggleSpace() {
        toggle.hidden = false;
        toggle.classList.add("grng-preview-toggle-reserved");
        toggle.setAttribute("aria-hidden", "true");
        toggle.tabIndex = -1;
    }

    function reservePreviewSpace() {
        if (!awaitingPreviewCards || previewSuppressed) return;
        const cards = document.querySelector("#cards-container .card-outer");
        if (!cards) return;

        previewRoot.hidden = false;
        reserveToggleSpace();
    }

    const luckDisplay = document.createElement("span");
    luckDisplay.id = "grng-preview-luck";
    luckDisplay.hidden = true;

    const controlRow = document.createElement("div");
    controlRow.className = "hlist";
    const controlRowStartSpacer = document.createElement("div");
    controlRowStartSpacer.className = "spacer";
    const controlRowEndSpacer = document.createElement("div");
    controlRowEndSpacer.className = "spacer";
    controlRow.append(controlRowStartSpacer, toggle, luckDisplay, controlRowEndSpacer);

    previewRoot.append(controlRow, panel);

    /* -------------------- Get/Update EP Text -------------------- */

    function getCandidateEpText(candidate) {
        const epValue = candidate?.ep;
        const hasHiddenRarity = !(candidate?.["appearant_rarity"] == undefined || candidate?.["appearant_rarity"] == candidate?.rarity || !(candidate?.unknown));
        const formattedEp = typeof epValue === "number" && Number.isFinite(epValue) ? new Intl.NumberFormat().format(epValue) : "∞";
        return `${formattedEp} EP${hasHiddenRarity ? " (hidden)" : ""}`;
    }

    function updateCandidateEpText(candidates) {
        const epElements = panel.querySelectorAll(".grng-preview-ep");
        let metadataReady = true;

        candidates.forEach((candidate, index) => {
            const hasRarity = candidate != null &&
                Object.prototype.hasOwnProperty.call(candidate, "appearant_rarity");
            const hasUnknown = candidate != null &&
                Object.prototype.hasOwnProperty.call(candidate, "unknown");
            if (!hasRarity || !hasUnknown) {
                metadataReady = false;
            }

            const ep = epElements[index];
            if (!ep) return;
            const text = getCandidateEpText(candidate);
            if (ep.textContent !== text) ep.textContent = text;
        });

        return metadataReady;
    }

    /* -------------------- Metadata Watch -------------------- */

    function cancelCandidateMetadataCheck() {
        clearTimeout(candidateMetadataTimer);
        candidateMetadataTimer = undefined;
    }

    function watchCandidateMetadata(candidates, requestId) {
        cancelCandidateMetadataCheck();
        let checksRemaining = 50;

        function check() {
            if (requestId !== latestRequest || lastCandidates !== candidates || previewSuppressed) {
                candidateMetadataTimer = undefined;
                return;
            }
            if (updateCandidateEpText(candidates) || checksRemaining <= 0) {
                candidateMetadataTimer = undefined;
                return;
            }

            checksRemaining -= 1;
            candidateMetadataTimer = setTimeout(check, 100);
        }

        check();
    }

    /* -------------------- Toggle Fade -------------------- */

    function revealToggle() {
        toggle.classList.remove("grng-preview-toggle-reserved");
        toggle.removeAttribute("aria-hidden");
        toggle.removeAttribute("tabindex");
    }
    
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

    /* -------------------- Find/Watch Reroll Button -------------------- */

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
        return [...document.querySelectorAll("button")].find(button => button.textContent.trim().toLowerCase() === "change fate");
    }

    /* -------------------- Install and Align Preview UI -------------------- */

    // Keep the preview panel below the cards and the toggle beside Change Fate (when present).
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
            controlRow.remove();
            watchRerollFade(adjacentButton);
            if (needsPlacement && lastCandidates.length > 0 && !previewRoot.hidden) {
                syncToggleFade(adjacentButton);
            }
        } else {
            if (controlRow.parentElement !== previewRoot || controlRow.nextElementSibling !== panel) {
                previewRoot.insertBefore(controlRow, panel);
            }
            const needsPlacement = toggle.parentElement !== controlRow ||
                toggle.previousElementSibling !== controlRowStartSpacer ||
                luckDisplay.parentElement !== controlRow ||
                luckDisplay.previousElementSibling !== toggle ||
                luckDisplay.nextElementSibling !== controlRowEndSpacer;
            if (needsPlacement) {
                controlRow.insertBefore(toggle, controlRowEndSpacer);
                controlRow.insertBefore(luckDisplay, controlRowEndSpacer);
            }
            if (needsPlacement && lastCandidates.length > 0 && !previewRoot.hidden) {
                fadeToggleIn();
            }
        }
        return true;
    }

    // Mirror the game's viewport-based card sizing without reading animated card bounds.
    function alignPreviewCards(candidates) {
        const cardsContainer = document.querySelector("#cards-container");
        const inner = cardsContainer?.parentElement;
        if (!inner || candidates.length === 0) return;

        const innerRect = inner.getBoundingClientRect();
        if (innerRect.width === 0) return;

        const dimensions = candidates.map(candidate => {
            const dimension = candidate?.dimension;
            if (Array.isArray(dimension) &&
                Number.isFinite(dimension[0]) && dimension[0] > 0 &&
                Number.isFinite(dimension[1]) && dimension[1] > 0) {
                return dimension;
            }
            return DEFAULT_CARD_DIMENSION;
        });
        const totalWidth = dimensions.reduce(
            (total, [width]) => total + width,
            CARD_MARGIN * dimensions.length
        );
        const maxHeight = Math.max(...dimensions.map(([, height]) => height));
        const scale = Math.min(
            1,
            document.body.clientWidth / totalWidth,
            (document.body.clientHeight - CARD_VERTICAL_RESERVE) / maxHeight
        );
        const scaledTotalWidth = totalWidth * scale;
        const scaledMargin = CARD_MARGIN * scale;
        const rowCenter = innerRect.left + innerRect.width / 2;
        const firstCardLeft = rowCenter - scaledTotalWidth / 2 + scaledMargin / 2;
        const lastCardRight = rowCenter + scaledTotalWidth / 2 - scaledMargin / 2;

        previewRoot.style.width = `${innerRect.width}px`;
        previewRoot.style.transform = "none";
        const previewLeft = previewRoot.getBoundingClientRect().left;
        previewRoot.style.transform = `translateX(${innerRect.left - previewLeft}px)`;
        panel.style.paddingLeft = `${Math.max(0, firstCardLeft - innerRect.left)}px`;
        panel.style.paddingRight = `${Math.max(0, innerRect.right - lastCardRight)}px`;
        const previewCards = [...panel.querySelectorAll(".grng-preview-card")];
        dimensions.forEach(([width], index) => {
            const previewCard = previewCards[index];
            if (!previewCard) return;
            const scaledWidth = width * scale;
            const gap = index < dimensions.length - 1 ? scaledMargin : 0;
            previewCard.style.width = `${scaledWidth}px`;
            previewCard.style.flex = `0 0 ${scaledWidth}px`;
            previewCard.style.marginRight = `${gap}px`;
            const badgeList = previewCard.querySelector("ul");
            if (badgeList) {
                const fontSize = Math.min(14, Math.max(8, scaledWidth * 0.070));
                badgeList.style.fontSize = `${fontSize}px`;
            }
        });
    }

    function schedulePreviewAlignment() {
        if (previewRoot.hidden || awaitingPreviewCards || lastCandidates.length === 0) return;
        if (alignmentFrame !== undefined) return;
        alignmentFrame = requestAnimationFrame(() => {
            alignmentFrame = undefined;
            alignPreviewCards(lastCandidates);
        });
    }

    function cancelScheduledPreviewAlignment() {
        if (alignmentFrame !== undefined) {
            cancelAnimationFrame(alignmentFrame);
            alignmentFrame = undefined;
        }
    }
    
    /* -------------------- Mutation Observers -------------------- */

    function mutationContainsSelector(records, selector) {
        return records.some(record => {
            const nodes = [...record.addedNodes, ...record.removedNodes];
            return nodes.some(node =>
                node instanceof Element && (node.matches(selector) || node.querySelector(selector))
            );
        });
    }

    function isPreviewStructureMutation(records) {
        return records.some(record =>
            record.target instanceof Element && record.target.id === "reroll-button"
        ) || mutationContainsSelector(records, "#layer-main, #cards-container, .card-outer, #reroll-button");
    }

    /* -------------------- Render Preview Cards -------------------- */

    // Render the preview with rarity, EP, badges, and timestamp information.
    function renderCandidates(candidates, requestId = latestRequest) {
        cancelCandidateMetadataCheck();
        lastCandidates = candidates;
        awaitingPreviewCards = false;
        previewSuppressed = false;
        console.debug(`[Good RNGdle Number Preview] Rendering candidates:`, candidates);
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
            ep.className = "grng-preview-ep";
            ep.textContent = getCandidateEpText(candidate);
            console.debug(JSON.stringify({
                number: candidate?.number,
                appearant_rarity: candidate?.appearant_rarity ?? "<undefined>",
                unknown: candidate?.unknown ?? "<undefined>",
                rarity: candidate?.rarity ?? "<undefined>",
                keys: Object.keys(candidate ?? {})
            }));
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
            console.debug(`[Good RNGdle Number Preview] Badges for number ${candidate.number}:`, badges);
            const badgeHeading = document.createElement("p");
            const newBadgeCount = badges.filter(b => b.isNew).length;
            if (newBadgeCount > 0) {
                badgeHeading.textContent = `${badges.length} Badges (${newBadgeCount} new):`;
            } else {
                badgeHeading.textContent = `${badges.length} Badges:`;
            }
            badgeHeading.className = "grng-preview-badge-heading";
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
                        const star = document.createElement("span");
                        star.className = "grng-preview-badge-new-star";
                        star.setAttribute("aria-hidden", "true");
                        star.style.setProperty("--delay", `${-Math.random() * 1000}ms`);

                        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
                        svg.setAttribute("viewBox", "0 0 1024 1024");
                        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
                        path.setAttribute("d", NEW_BADGE_STAR_PATH);
                        svg.append(path);
                        star.append(svg);
                        item.append(star);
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
            setPreviewInfoVisible(true);
        } else {
            setPreviewInfoVisible(false);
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
        cancelScheduledPreviewAlignment();
        if (candidates.length > 0) alignPreviewCards(candidates);
        watchCandidateMetadata(candidates, requestId);
    }

    function getCurrentCandidates() {
        if (typeof state !== "undefined" && state != null && Array.isArray(state.cards)) {
            console.debug(`[Good RNGdle Number Preview] Retrieved current candidates from state:`, state.cards);
            return state.cards;
        }
        return null;
    }

    function restoreCurrentCandidates() {
        const cardsRow = document.querySelector("#cards-container")?.parentElement;
        if (!cardsRow || cardsRow.getBoundingClientRect().width === 0) return false;
        const candidates = getCurrentCandidates();
        console.debug(`[Good RNGdle Number Preview] Restoring current candidates:`, candidates);
        if (!candidates?.length) return false;
        clearInterval(startupStateTimer);
        startupStateTimer = undefined;
        renderCandidates(candidates);
        return true;
    }

    /* -------------------- Initialization -------------------- */

    storedLuck = readStoredLuck();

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

    // Recalculate size on viewport changes.
    window.addEventListener("resize", schedulePreviewAlignment);
    const layoutObserver = new MutationObserver(records => {
        if (!isPreviewStructureMutation(records)) return;

        installPreviewUI();

        // Reserve preview space if needed.
        if (!awaitingPreviewCards || previewSuppressed) return;
        const cards = document.querySelector("#cards-container .card-outer");
        if (!cards) return;

        previewRoot.hidden = false;
        reserveToggleSpace();
    });
    layoutObserver.observe(document.documentElement, { childList: true, subtree: true });
    installPreviewUI();

    const originalSend = window.send;
    if (typeof originalSend !== "function") {
        console.error("[Good RNGdle Number Preview] Could not find the game's send() function.");
        return;
    }

    // Hide the preview if a card is selected.
    document.addEventListener("click", event => {
        const target = event.target;
        if (!(target instanceof Element) ||
            !target.closest("#cards-container .card-outer .card.clickable")) {
            return;
        }
        latestRequest += 1;
        cancelCandidateMetadataCheck();
        cancelScheduledPreviewAlignment();
        awaitingPreviewCards = false;
        previewSuppressed = true;
        restoreOpenPanelAfterReroll = false;
        clearTimeout(previewTimer);
        previewRoot.hidden = true;
        toggle.hidden = true;
        setPreviewInfoVisible(false);
    }, true);

    // Observe the game's responses.
    window.send = async function (...args) {
        const action = args[0];
        console.debug(`[Good RNGdle Number Preview] Intercepted send() with action: ${action}`);
        if (action === "pull" || action === "reroll" || action === "select") {
            clearInterval(startupStateTimer);
            startupStateTimer = undefined;
            latestRequest += 1;
            cancelCandidateMetadataCheck();
            cancelScheduledPreviewAlignment();
            awaitingPreviewCards = false;
            previewSuppressed = action === "select";
            clearTimeout(previewTimer);
            previewRoot.hidden = true;
            toggle.hidden = true;
            restoreOpenPanelAfterReroll = action === "reroll" && !panel.hidden;
            setPreviewInfoVisible(false);
        }
        const requestId = latestRequest;
        const response = await originalSend.apply(this, args);

        console.debug(`[Good RNGdle Number Preview] Received response from original send():`, response);
        /*
        example response structure:
        {"status": "success","hidden_badges": {},"hidden_rarities": {},"unknown_cards": {},"luck": 3,"state": {"config": {"enchant": null,"ascension": 0},"cards": [...]}}
        */

        if ((action === "pull" || action === "reroll") && requestId === latestRequest) {
            storeLuck(response);
            const candidates = Array.isArray(response?.state?.cards) ? response.state.cards : null;
            console.debug(`[Good RNGdle Number Preview] Current candidates from response:`, candidates);
            if (candidates) {
                awaitingPreviewCards = true;
                previewSuppressed = false;
                reservePreviewSpace();
                const delay = action === "pull" ? 1500 : 1000;

                // Schedule the preview rendering after a delay.
                previewTimer = setTimeout(() => {
                    if (requestId === latestRequest) renderCandidates(candidates, requestId);
                }, delay);
            }
        }
        return response;
    };
})();
