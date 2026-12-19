require("dotenv").config();
const http = require("http");
const db = require("./db");

const PORT = process.env.PORT || 5000;

// Read incoming request data
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";

    req.on("data", (chunk) => {
      body += chunk;

      if (body.length > 5 * 1024 * 1024) {
        reject(new Error("CSV file is too large"));
        req.destroy();
      }
    });

    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

// CSV parser
function parseCSV(csv) {
  const rows = [];
  let row = [];
  let value = "";
  let insideQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];

    if (char === '"' && insideQuotes && csv[i + 1] === '"') {
      value += '"';
      i++;
    } else if (char === '"') {
      insideQuotes = !insideQuotes;
    } else if (char === "," && !insideQuotes) {
      row.push(value.trim());
      value = "";
    } else if ((char === "\n" || char === "\r") && !insideQuotes) {
      if (char === "\r" && csv[i + 1] === "\n") i++;

      row.push(value.trim());

      if (row.some((item) => item !== "")) {
        rows.push(row);
      }

      row = [];
      value = "";
    } else {
      value += char;
    }
  }

  row.push(value.trim());

  if (row.some((item) => item !== "")) {
    rows.push(row);
  }

  return rows;
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  res.setHeader("Content-Type", "application/json");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  // CSV UPLOAD
  if (req.method === "POST" && req.url === "/upload") {
    let transactionStarted = false;

    try {
      const body = await readBody(req);
      const rows = parseCSV(body);

      if (rows.length < 2) {
        res.writeHead(400);
        return res.end(
          JSON.stringify({
            message: "CSV contains no records",
          }),
        );
      }

      const headers = rows[0].map((h) =>
        h
          .replace(/^\uFEFF/, "")
          .toLowerCase()
          .trim(),
      );

      const required = ["name", "email", "company", "country"];

      if (!required.every((h) => headers.includes(h))) {
        res.writeHead(400);
        return res.end(
          JSON.stringify({
            message: "Required columns: name,email,company,country",
          }),
        );
      }

      const indexes = {
        name: headers.indexOf("name"),
        email: headers.indexOf("email"),
        company: headers.indexOf("company"),
        country: headers.indexOf("country"),
      };

      const connection = db.promise();

      await connection.beginTransaction();
      transactionStarted = true;

      let inserted = 0;
      let duplicatesRemoved = 0;
      let invalidRows = 0;

      for (const row of rows.slice(1)) {
        const name = (row[indexes.name] || "").trim();
        const email = (row[indexes.email] || "").trim().toLowerCase();
        const company = (row[indexes.company] || "").trim();
        const country = (row[indexes.country] || "").trim();

        if (!name || !email) {
          invalidRows++;
          continue;
        }

        try {
          await connection.execute(
            `INSERT INTO leads
                        (name, email, company, country)
                        VALUES (?, ?, ?, ?)`,
            [name, email, company, country],
          );

          inserted++;
        } catch (err) {
          if (err.code === "ER_DUP_ENTRY") {
            duplicatesRemoved++;
          } else {
            throw err;
          }
        }
      }

      await connection.commit();
      transactionStarted = false;

      res.writeHead(200);

      res.end(
        JSON.stringify({
          message: "CSV uploaded successfully",
          totalRows: rows.length - 1,
          inserted,
          duplicatesRemoved,
          invalidRows,
        }),
      );
    } catch (error) {
      if (transactionStarted) {
        try {
          await db.promise().rollback();
        } catch (rollbackError) {
          console.error("Rollback error:", rollbackError);
        }
      }

      console.error("UPLOAD ERROR:", error);

      res.writeHead(500);

      res.end(
        JSON.stringify({
          message: "Upload failed",
          error: error.message,
        }),
      );
    }

    return;
  }

  // SEARCH BY NAME OR COMPANY
  if (req.method === "GET" && req.url.startsWith("/leads")) {
    try {
      const url = new URL(req.url, `http://localhost:${PORT}`);
      const search = url.searchParams.get("search") || "";

      const [results] = await db.promise().execute(
        `SELECT * FROM leads
                 WHERE name LIKE ? OR company LIKE ?
                 ORDER BY id DESC`,
        [`%${search}%`, `%${search}%`],
      );

      res.writeHead(200);
      res.end(JSON.stringify(results));
    } catch (error) {
      console.error("SEARCH ERROR:", error);

      res.writeHead(500);
      res.end(
        JSON.stringify({
          error: error.message,
        }),
      );
    }

    return;
  }

  // API health check
  if (req.method === "GET" && (req.url === "/" || req.url === "/health")) {
    res.writeHead(200);
    return res.end(
      JSON.stringify({
        message: "Lead Manager API is running",
        status: "OK",
      }),
    );
  }

  res.writeHead(404);
  res.end(
    JSON.stringify({
      message: "API route not found",
    }),
  );
});

server.listen(PORT, () => {
  console.log("MySQL connection initialized");
  console.log(`Server running at http://localhost:${PORT}`);
});
