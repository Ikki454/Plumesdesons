// Construction du bundle three.js réduit (voir README.md). Non déployé.
// THREE_PKG = dossier « package » du paquet three décompressé (hors du projet).
const pkg = process.env.THREE_PKG;
if (!pkg) throw new Error('THREE_PKG manquant : voir vendor/three/README.md');

export default {
    input: 'vendor/three/entry.js',
    platform: 'browser',
    resolve: { alias: { three: `${pkg}/build/three.module.js` } },
    output: {
        file: 'vendor/three/three-0.187.0-2.min.js',
        format: 'esm',
        minify: true,
        comments: { legal: true },
    },
};
