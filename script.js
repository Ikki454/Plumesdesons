// --- Source de contenu -------------------------------------------------
// Le contenu (créations, événements) est géré depuis le Sanity Studio
// (dossier studio/, voir CLAUDE.md) plutôt que dans data.json à la main.
// data.json reste en secours automatique si Sanity est injoignable.
// index.html contient aussi une copie statique des créations (pour les
// robots et les visiteurs sans JavaScript) : elle est remplacée ici.
const SANITY_PROJECT_ID = "0udv7977";
const SANITY_DATASET = "production";
const SITE_URL = "https://plumesdesons.vercel.app/";
const ACCENTS = ["rose", "ochre", "moss"];

async function loadData() {
    let creations = [];
    let events = [];
    let loadedFromSanity = false;

    if (SANITY_PROJECT_ID && SANITY_PROJECT_ID !== "REMPLACER_PAR_VOTRE_PROJECT_ID") {
        try {
            const result = await fetchFromSanity();
            creations = result.creations || [];
            events = result.events || [];
            loadedFromSanity = true;
        } catch (err) {
            console.error("Impossible de charger le contenu depuis Sanity, retour sur data.json :", err);
        }
    }

    if (!loadedFromSanity) {
        const response = await fetch('data.json');
        const data = await response.json();
        creations = data.creations.map((c) => ({...c, imageAlt: c.image_alt}));
        events = data.events.map((e) => ({...e, jourMois: e.jour_mois}));
    }

    generateCreations(creations);
    generateFuturEvents(events);
}

async function fetchFromSanity() {
    const query = `{
        "creations": *[_type == "creation"] | order(order asc){
            title, description, "image": image.asset->url, imageAlt, annee, type, link
        },
        "events": *[_type == "event"] | order(order asc){
            title, description, jourMois, date, ouvertAuPublic, lieu, heure, link
        }
    }`;
    const url = `https://${SANITY_PROJECT_ID}.apicdn.sanity.io/v2024-01-01/data/query/${SANITY_DATASET}?query=${encodeURIComponent(query)}`;

    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Réponse Sanity ${response.status}`);
    }
    const json = await response.json();
    return json.result;
}

// --- Sécurité : liens venant du CMS ------------------------------------
// Le champ "link" est libre dans Sanity. On n'accepte qu'une page du site
// ("oemm.html", "nrl.html#teaser"), une ancre ("#noscreations") ou une
// adresse https. Tout le reste (javascript:, data:, etc.) devient "#".
function safeHref(link) {
    if (typeof link !== "string") return "#";
    const value = link.trim();
    if (/^#[\w-]*$/.test(value)) return value;
    if (/^[\w-]+\.html(#[\w-]*)?$/.test(value)) return value;
    try {
        const url = new URL(value);
        if (url.protocol === "https:") return url.href;
    } catch {
        // pas une adresse absolue
    }
    return "#";
}

// Images Sanity : taille adaptée et format moderne (WebP/AVIF) servis par le CDN.
function sizedImage(src, width) {
    if (typeof src === "string" && src.startsWith("https://cdn.sanity.io/")) {
        return `${src}?w=${width}&fit=max&auto=format`;
    }
    return src;
}

function notifyCarousel(element) {
    const root = element && element.closest("[data-c3d]");
    if (root) root.dispatchEvent(new CustomEvent("c3d:update"));
}

function generateCreations(creations) {
    const creationGrid = document.querySelector(".grid_container");
    creationGrid.replaceChildren();

    for (let i=0; i < creations.length; i++) {
        const article = creations[i];
        const href = safeHref(article.link);
        const image = sizedImage(article.image, 900);

        const linkElement = document.createElement("a");
        linkElement.href = href;
        // Données pour le carrousel 3D (js/carousel3d.js).
        linkElement.dataset.c3dSlide = "";
        linkElement.dataset.c3dImage = image || "";
        linkElement.dataset.c3dKicker = [article.annee, article.type].filter(Boolean).join(" · ");
        linkElement.dataset.c3dAccent = ACCENTS[i % ACCENTS.length];
        if (href.endsWith(".html") || href.startsWith("https:")) linkElement.dataset.c3dHref = href;

        const cellElement = document.createElement("div");
        cellElement.classList.add("grid_cell");

        const imageElement = document.createElement("img");
        if (image) imageElement.src = image;
        imageElement.alt = article.imageAlt || "";
        imageElement.loading = "lazy";
        imageElement.decoding = "async";

        const articleElement = document.createElement("div");
        articleElement.classList.add("grid_cell_text");

        const article1 = document.createElement("div");
        const titleElement = document.createElement("h3");
        titleElement.innerText = article.title;

        const article2 = document.createElement("div");
        const descriptionElement = document.createElement("p");
        descriptionElement.innerText = article.description || "";

        const article3 = document.createElement("div");
        article3.classList.add("grid_cell_date_type");

        const dateElement = document.createElement("p");
        dateElement.innerText = article.annee || "";

        const article4 = document.createElement("div");
        const typeElement = document.createElement("p");
        typeElement.innerText = article.type || "";

        creationGrid.appendChild(linkElement);
        linkElement.appendChild(cellElement);

        cellElement.appendChild(imageElement);
        cellElement.appendChild(articleElement);

        articleElement.appendChild(article1);
        articleElement.appendChild(article2);
        articleElement.appendChild(article3);

        article1.appendChild(titleElement);
        article2.appendChild(descriptionElement);
        article3.appendChild(dateElement);
        article3.appendChild(article4);
        article4.appendChild(typeElement);
    }

    notifyCarousel(creationGrid);
}

// Une représentation avec une vraie date (champ "date" dans Sanity) disparaît
// le lendemain. Sans date, elle reste affichée jusqu'à ce qu'on l'enlève.
function isUpcoming(event) {
    if (!event.date) return true;
    const when = new Date(event.date);
    if (Number.isNaN(when.getTime())) return true;
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    return when >= startOfToday;
}

// Données structurées Event (Google) : seulement pour les représentations
// datées et ouvertes au public (pas les séances réservées d'un RPE).
function addEventStructuredData(events) {
    document.querySelectorAll("script[data-events-jsonld]").forEach((s) => s.remove());
    const items = events
        .filter((e) => e.date && e.ouvertAuPublic && e.lieu)
        .map((e) => {
            const href = safeHref(e.link);
            return {
                "@context": "https://schema.org",
                "@type": "Event",
                name: e.title,
                description: e.description || undefined,
                startDate: e.date,
                eventStatus: "https://schema.org/EventScheduled",
                eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
                location: { "@type": "Place", name: e.lieu, address: e.lieu },
                performer: { "@id": `${SITE_URL}#duo`, "@type": "PerformingGroup", name: "Les Plumes de Sons" },
                organizer: { "@id": `${SITE_URL}#duo` },
                url: href === "#" ? SITE_URL : new URL(href, SITE_URL).href,
            };
        });
    if (!items.length) return;
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.dataset.eventsJsonld = "";
    script.textContent = JSON.stringify(items).replace(/</g, "\\u003c");
    document.head.appendChild(script);
}

function generateFuturEvents(allEvents) {
    const futurEventsSection = document.querySelector(".future_events_container");
    const eventsList = futurEventsSection.querySelector(".future_events_list") || futurEventsSection;
    eventsList.replaceChildren();

    const events = allEvents.filter(isUpcoming);
    addEventStructuredData(events);

    if (events.length > 0) {
        for (let i=0; i < events.length; i++) {
            const event = events[i];
            const href = safeHref(event.link);

            const eventElement = document.createElement("div");
            eventElement.classList.add("future_events");
            eventElement.classList.add("event" + (i+1));
            // Données pour le carrousel 3D (js/carousel3d.js).
            eventElement.dataset.c3dSlide = "";
            eventElement.dataset.c3dBig = event.jourMois || "";
            eventElement.dataset.c3dTitle = event.title || "";
            eventElement.dataset.c3dMeta = [event.lieu, event.heure].filter(Boolean).join(" · ");
            eventElement.dataset.c3dAccent = ACCENTS[i % ACCENTS.length];
            if (href !== "#") eventElement.dataset.c3dHref = href;

            const articleElement = document.createElement("div");

            // Lien stylé en bouton (un <button> dans un <a> n'est pas valide).
            const linkElement = document.createElement("a");
            linkElement.href = href;
            linkElement.classList.add("event_btn");
            linkElement.innerText = "voir details";

            const titleElement = document.createElement("h3");
            titleElement.innerText = event.title;

            const descriptionElement = document.createElement("p");
            descriptionElement.innerText = event.description || "";

            const article1 = document.createElement("div");
            article1.classList.add("f_e_info");

            const dateElement1 = document.createElement("p");
            dateElement1.innerText = event.jourMois || "";

            const dateElement2 = document.createElement("p");
            dateElement2.innerText = event.lieu || "";

            const dateElement3 = document.createElement("p");
            dateElement3.innerText = event.heure || "";

            eventsList.appendChild(eventElement);

            eventElement.appendChild(articleElement);
            eventElement.appendChild(linkElement);

            articleElement.appendChild(titleElement);
            articleElement.appendChild(descriptionElement);
            articleElement.appendChild(article1);

            article1.appendChild(dateElement1);
            article1.appendChild(dateElement2);
            article1.appendChild(dateElement3);
        }
    } else {
        const articleElement = document.createElement("div");
        articleElement.classList.add("no_event");

        const noEventText = document.createElement("p");
        noEventText.innerText = "Aucune représentation à venir pour le moment.";

        eventsList.appendChild(articleElement);
        articleElement.appendChild(noEventText);
    }

    notifyCarousel(futurEventsSection);
}

loadData();
