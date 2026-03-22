module.exports = {
  apps: [
    {
      name: "flash-api",
      cwd: ".",
      script: "services/api/src/server.js",
      exec_mode: "cluster",
      instances: process.env.PM2_API_INSTANCES || "max",
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: process.env.NODE_ENV || "production",
        ENV_FILE: process.env.ENV_FILE || "",
      },
    },
    {
      name: "flash-scanner",
      cwd: ".",
      script: "services/api/src/scanner.js",
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: process.env.NODE_ENV || "production",
        ENV_FILE: process.env.ENV_FILE || "",
      },
    },
  ],
};
