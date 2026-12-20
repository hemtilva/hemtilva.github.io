import {defineConfig, type Plugin} from 'vite';

/** Tells the browser about the 3D code and the fonts at once, instead of it finding them one after another. */
const ahead: Plugin = {
  name: 'ahead',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (_, {bundle}) =>
      Object.keys(bundle ?? {}).flatMap((file) => {
        const href = `/${file}`;
        if (/stage-.*\.js$/.test(file)) return [{tag: 'link', attrs: {rel: 'modulepreload', crossorigin: true, href}, injectTo: 'head' as const}];
        if (/\.woff2$/.test(file)) return [{tag: 'link', attrs: {rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true, href}, injectTo: 'head' as const}];
        return [];
      }),
  },
};

export default defineConfig({
  base: '/',
  plugins: [ahead],
  server: {watch: {ignored: ['**/.tools/**', '**/.aistudio/**']}},
  // three.js is loaded lazily, after the text is on screen
  build: {chunkSizeWarningLimit: 800},
});
