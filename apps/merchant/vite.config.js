import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import Components from "unplugin-vue-components/vite";
import { AntDesignVueResolver } from "unplugin-vue-components/resolvers";

export default defineConfig({
  plugins: [
    vue(),
    Components({
      resolvers: [AntDesignVueResolver({ importStyle: false })],
      dts: false,
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/ant-design-vue")) return "vendor-antd";
          if (id.includes("node_modules/@ant-design/icons-vue")) return "vendor-icons";
          if (id.includes("node_modules/vue")) return "vendor-vue";
          if (id.includes("node_modules")) return "vendor-misc";
        },
      },
    },
  },
});
