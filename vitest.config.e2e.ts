import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['test/**/*.e2e-spec.ts'],
        globals: true,
        root: './',
        fileParallelism: false,
        setupFiles: ['./test/setup.ts'],
        testTimeout: 30000,
        hookTimeout: 30000,
    },
    plugins: [
        swc.vite({
            module: { type: 'es6' },
        }),
    ],
});
