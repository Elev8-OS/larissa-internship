// Minimal static server, no dependencies. Serves index.html and /media with Range support (needed for video on Safari).
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".mp4": "video/mp4",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

http
  .createServer((req, res) => {
    const url = decodeURIComponent((req.url || "/").split("?")[0]);
    if (url === "/health") {
      res.writeHead(200, { "Content-Type": "text/plain" });
      return res.end("ok");
    }
    let rel = path.posix.normalize(url === "/" ? "/index.html" : url);
    if (rel !== "/index.html" && !rel.startsWith("/media/")) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      return res.end("Not found");
    }
    const file = path.join(ROOT, path.normalize(rel));
    if (!file.startsWith(ROOT)) {
      res.writeHead(403);
      return res.end();
    }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        return res.end("Not found");
      }
      const type = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
      const cache = rel === "/index.html" ? "public, max-age=300" : "public, max-age=86400";
      if (rel === "/index.html") {
        const proto = (req.headers["x-forwarded-proto"] || "http").split(",")[0];
        const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost";
        return fs.readFile(file, "utf8", (e2, html) => {
          if (e2) { res.writeHead(500); return res.end("Server error"); }
          const out = html.split("__ORIGIN__").join(proto + "://" + host);
          res.writeHead(200, { "Content-Type": type, "Cache-Control": "public, max-age=300" });
          res.end(out);
        });
      }
      const range = req.headers.range;
      if (range) {
        const m = /bytes=(\d*)-(\d*)/.exec(range);
        let start = m && m[1] ? parseInt(m[1], 10) : 0;
        let end = m && m[2] ? parseInt(m[2], 10) : st.size - 1;
        if (isNaN(start) || isNaN(end) || start > end || start >= st.size) {
          res.writeHead(416, { "Content-Range": "bytes */" + st.size });
          return res.end();
        }
        end = Math.min(end, st.size - 1);
        res.writeHead(206, {
          "Content-Type": type,
          "Content-Range": "bytes " + start + "-" + end + "/" + st.size,
          "Accept-Ranges": "bytes",
          "Content-Length": end - start + 1,
          "Cache-Control": cache,
        });
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, {
        "Content-Type": type,
        "Content-Length": st.size,
        "Accept-Ranges": "bytes",
        "Cache-Control": cache,
      });
      fs.createReadStream(file).pipe(res);
    });
  })
  .listen(PORT, "0.0.0.0", () => console.log("Listening on " + PORT));
