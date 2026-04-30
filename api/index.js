const { getRequestListener } = require("@hono/node-server");
const { app } = require("../dist/app");

module.exports = getRequestListener(app.fetch);
