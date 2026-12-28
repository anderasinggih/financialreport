/* eslint-disable @typescript-eslint/no-require-imports */
process.env.NODE_ENV = "production"
process.env.UV_THREADPOOL_SIZE = process.env.UV_THREADPOOL_SIZE || "2"

const http = require("node:http")
const { parse } = require("node:url")
const next = require("next")

const dev = false
const hostname = process.env.HOSTNAME || "0.0.0.0"
const port = Number.parseInt(process.env.PORT || "3000", 10)

const app = next({ dev, hostname, port, dir: __dirname })
const handle = app.getRequestHandler()

app
  .prepare()
  .then(() => {
    const server = http.createServer((req, res) => {
      const parsedUrl = parse(req.url || "/", true)
      handle(req, res, parsedUrl)
    })

    if (typeof PhusionPassenger !== "undefined") {
      server.listen("passenger")
    } else {
      server.listen(port, hostname, () => {
        console.log(`Anderasinggih Financial Report ready on http://${hostname}:${port}`)
      })
    }
  })
  .catch((err) => {
    console.error("Failed to start Next.js server:", err)
    process.exit(1)
  })
