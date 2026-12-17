// ==UserScript==
// @name         Good RNGdle Number Preview
// @namespace    https://prod.kr/
// @version      2.0.1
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
            margin: 14px auto 20px;
            box-sizing: border-box;
            color: #fff;
            font: inherit;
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
        }
        #grng-preview-toggle[hidden] {
            display: none !important;
        }
        #grng-preview-toggle:hover {
            filter: brightness(1.2);
        }
        #grng-preview-panel {
            display: flex;
            box-sizing: border-box;
            margin-top: 10px;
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
            margin: 4px 0 0;
            padding: 0;
            list-style: none;
        }
        .grng-preview-card li {
            margin: 1px 2px;
            white-space: normal;
            overflow-wrap: anywhere;
            word-break: break-word;
        }
        .greg-preview-badge-new { border: 1px solid white; }
        .greg-preview-badge {
            background-color: #141416;
            border-color: none;
            color: color-mix(in oklab, var(--fgcolor) 75%, white);
            padding: 4px;
            border-radius: 4px;
        }
        .greg-preview-badge-trash { --fgcolor: gray; }
        .greg-preview-badge-common { --fgcolor: white; }
        .greg-preview-badge-uncommon { --fgcolor: green; background-color: rgba(0, 128, 0, 0.25); }
        .greg-preview-badge-rare { --fgcolor: blue; background-color: rgba(0, 0, 255, 0.25); }
        .greg-preview-badge-epic { --fgcolor: purple; background-color: rgba(128, 0, 128, 0.25); }
        .greg-preview-badge-unique { --fgcolor: orange; background-color: rgba(255, 128, 0, 0.25); }
        .greg-preview-badge-mythic { --fgcolor: red; background-color: rgba(255, 0, 0, 0.25); }
        .greg-preview-badge-legendary { --fgcolor: yellow; text-shadow: 0 0 1px black, 0 0 2px black, 0 0 4px black, 0 0 8px black; background-color: rgba(0, 0, 0, 0.25); }
        .greg-preview-badge-unreal { --fgcolor: cyan; text-shadow: 0 0 1px blue, 0 0 2px blue, 0 0 4px blue, 0 0 8px blue; background-color: rgba(0, 0, 64, 0.5); }
    `;
    document.head.append(style);
    document.documentElement.style.setProperty('overflow-y', 'auto', 'important');
    document.body.style.setProperty('overflow-y', 'auto', 'important');

    const previewRoot = document.createElement("section");
    previewRoot.id = "grng-preview";
    previewRoot.setAttribute("aria-label", "Candidate previews");

    const toggle = document.createElement("button");
    toggle.id = "grng-preview-toggle";
    toggle.type = "button";
    toggle.textContent = "Show info";
    toggle.setAttribute("aria-expanded", "false");

    const panel = document.createElement("div");
    panel.id = "grng-preview-panel";
    panel.hidden = true;
    panel.setAttribute("aria-live", "polite");

    previewRoot.hidden = true;
    toggle.hidden = true;
    let lastCandidates = [];

    // Collapse the details.
    function hidePreviewInfo() {
        panel.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
        toggle.textContent = "Show info";
    }

    // Toggle the numbers' details.
    toggle.addEventListener("click", () => {
        panel.hidden = !panel.hidden;
        toggle.setAttribute("aria-expanded", String(!panel.hidden));
        toggle.textContent = panel.hidden ? "Show info" : "Hide info";
    });

    previewRoot.append(toggle, panel);

    // Place the preview toggle beside Change Fate and the details beneath the cards.
    function installPreviewUI() {
        const postroll = document.querySelector("#postroll");
        if (!postroll || previewRoot.isConnected) return Boolean(postroll);
        const rerollButton = document.querySelector("#reroll");
        if (rerollButton) postroll.insertBefore(toggle, rerollButton.nextSibling);
        postroll.append(previewRoot);
        return true;
    }

    if (!installPreviewUI()) {
        // Wait for the game to create its roll UI before installing the preview controls.
        const observer = new MutationObserver(() => {
            if (installPreviewUI()) observer.disconnect();
        });
        observer.observe(document.documentElement, { childList: true, subtree: true });
    }

    // Match each details card's width, spacing, and horizontal position to its game card.
    function alignPreviewCards(candidates) {
        const inner = document.querySelector("#postroll-inner");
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
                const fontSize = Math.min(14, Math.max(10, rect.width * 0.070));
                badgeList.style.fontSize = `${fontSize}px`;
            }
        });
    }

    // Build the preview cards from card data.
    function renderCandidates(candidates) {
        lastCandidates = candidates;
        panel.replaceChildren();

        candidates.forEach((candidate, index) => {
            const card = document.createElement("article");
            card.className = "grng-preview-card";

            const rarityData = typeof RARITY === "undefined" ? {} : RARITY;
            const badgeData = typeof BADGES === "undefined" ? {} : BADGES;

            // Determine the rarity name and color for the card.
            const rarityName = typeof window.getRarity === "function"
                    ? window.getRarity(candidate.ep)
                    : "unknown";
            const rarityColor = rarityData[rarityName]?.color;

            // Create the heading element for the card: number with rarity color.
            // const heading = document.createElement("h2");
            // heading.textContent = `${String(candidate.number ?? "Unknown")}`;
            // if (typeof rarityColor === "number") {
            //     heading.style.color = `color-mix(in oklab, #${rarityColor.toString(16).padStart(6, "0")} 85%, white)`;
            //     heading.style.fontSize = "30px";
            // }
            // card.append(heading);

            // Create the EP section for the card: EP value with rarity color and info about hidden rarity.
            const ep = document.createElement("p");
            const epValue = candidate.ep;
            ep.textContent = `${typeof epValue === "number" && Number.isFinite(epValue)
                ? new Intl.NumberFormat().format(epValue)
                : "∞"} EP${candidate.rarityHidden ? " (hidden)" : ""}`;
            if (typeof rarityColor === "number") {
                ep.style.color = `color-mix(in oklab, #${rarityColor.toString(16).padStart(6, "0")} 85%, white)`;
            }
            card.append(ep);

            // Create the badges section for the card: number of badges and a list of badges with their rarity and color.
            const rarityNames = Object.keys(rarityData);
            const badges = Object.keys(candidate.badges ?? {}).map(name => {
                const badgeInfo = badgeData[name];
                const rarity = badgeInfo
                    ? window.getRarity(name)
                    : "ancient";
                const rarityInfo = rarityData[rarity];
                return {
                    name,
                    rarity,
                    rarityIndex: rarityNames.indexOf(rarity),
                    eep: badgeInfo?.eep ?? 0,
                    color: typeof rarityInfo?.color === "number"
                        ? `#${rarityInfo.color.toString(16).padStart(6, "0")}`
                        : "#fff",
                    isNew: data.id ? !Object.keys(data.users[data.id].badge_types_collected.ever).includes(name) : false
                };
            }).sort((a, b) =>
                b.rarityIndex - a.rarityIndex ||
                b.eep - a.eep ||
                a.name.localeCompare(b.name)
            );
            const badgeHeading = document.createElement("p");
            const newBadgeCount = badges.filter(b => b.isNew).length;
            if (newBadgeCount > 0) {
                badgeHeading.textContent = `${badges.length} Badges (${newBadgeCount} new):`;
            } else {
                badgeHeading.textContent = `${badges.length} Badges:`;
            }
            badgeHeading.style.fontSize = "0.8em";
            card.append(badgeHeading);

            if (badges.length === 0) {
                const none = document.createElement("p");
                none.textContent = "No badges";
                card.append(none);
            } else {
                const list = document.createElement("ul");
                for (const badge of badges) {
                    const item = document.createElement("li");
                    item.textContent = badge.name;
                    item.classList.add(`greg-preview-badge-${badge.rarity}`);
                    item.classList.add(`greg-preview-badge`);
                    if (badge.isNew) {
                        item.classList.add(`greg-preview-badge-new`);
                    }
                    list.append(item);
                }
                card.append(list);
            }

            panel.append(card);
        });

        previewRoot.hidden = candidates.length === 0;
        toggle.hidden = candidates.length === 0;
        alignPreviewCards(candidates);
    }

    function getCurrentCandidates() {
        if (typeof data !== "undefined" && Array.isArray(data?.state)) return data.state;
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
    const cardObserver = new MutationObserver(() => alignPreviewCards(lastCandidates));
    const postrollInner = document.querySelector("#postroll-inner");
    if (postrollInner) cardObserver.observe(postrollInner, { childList: true, subtree: true });

    const originalSend = window.send;
    if (typeof originalSend !== "function") {
        console.error("[Good RNGdle Number Preview] Could not find the game's send() function.");
        return;
    }

    let previewTimer;
    let latestRequest = 0;

    // Observe the game's existing roll responses.
    window.send = async function (...args) {
        const action = args[0];
        if (action === "roll" || action === "reroll" || action === "pick") {
            clearInterval(startupStateTimer);
            startupStateTimer = undefined;
            latestRequest += 1;
            clearTimeout(previewTimer);
            previewRoot.hidden = true;
            toggle.hidden = true;
            if (action !== "reroll") hidePreviewInfo();
        }
        const requestId = latestRequest;
        const response = await originalSend.apply(this, args);
        const candidates = Array.isArray(response?.state) ? response.state : getCurrentCandidates();
        if ((action === "roll" || action === "reroll") && Array.isArray(candidates)) {
            const delay = action === "roll" ? 3000 : 1500;

            // Schedule the preview rendering after a delay.
            previewTimer = setTimeout(() => {
                if (requestId === latestRequest) renderCandidates(candidates);
            }, delay);
        }
        return response;
    };
})();
