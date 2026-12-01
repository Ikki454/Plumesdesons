// Chargeur de la 3D (three.js) : n'est téléchargée que si le navigateur peut
// l'afficher. Sans WebGL, en mode économie de données ou si un module échoue,
// la page reste exactement la version HTML/CSS (image de fond, listes).

function webglAvailable() {
    try {
        const canvas = document.createElement('canvas');
        return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
    } catch {
        return false;
    }
}

const saveData = Boolean(navigator.connection && navigator.connection.saveData);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (webglAvailable() && !saveData) {
    // Fond animé de la page (fixé à la fenêtre) : décoratif, donc absent si
    // l'utilisateur limite les animations.
    if (!reduceMotion && document.querySelector('.hero_canvas')) {
        import('./hero-scene.js')
            .then((m) => m.initHero())
            .catch((err) => console.warn('Fond 3D indisponible :', err));
    }
    // Carrousels : utiles même en mouvement réduit (transitions instantanées).
    if (document.querySelector('[data-c3d]')) {
        import('./carousel3d.js')
            .then((m) => m.initCarousels())
            .catch((err) => console.warn('Carrousels 3D indisponibles :', err));
    }
}
