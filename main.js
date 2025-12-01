const express = require("express");
const { Command } = require("commander");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const swaggerUi = require("swagger-ui-express");

const program = new Command();

program
  .requiredOption("-h, --host <host>", "Server host")
  .requiredOption("-p, --port <port>", "Server port")
  .requiredOption("-c, --cache <cacheDir>", "Cache directory");

program.parse(process.argv);
const options = program.opts();

if (!fs.existsSync(options.cache)) {
  fs.mkdirSync(options.cache, { recursive: true });
}

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, options.cache);
  },
  filename(req, file, cb) {
    cb(null, Date.now() + "-" + file.originalname);
  }
});

const upload = multer({ storage });

let inventory = [];
let nextId = 1;

function findItem(id) {
  return inventory.find((item) => item.id === Number(id));
}

function makeItemResponse(item) {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    photoUrl: item.photo ? `/inventory/${item.id}/photo` : null
  };
}

app.post("/register", upload.single("photo"), (req, res) => {
  const { inventory_name, description } = req.body;

  if (!inventory_name || inventory_name.trim() === "") {
    return res.status(400).send("inventory_name is required");
  }

  const item = {
    id: nextId++,
    name: inventory_name.trim(),
    description: (description || "").trim(),
    photo: req.file ? req.file.filename : null
  };

  inventory.push(item);
  res.status(201).json(makeItemResponse(item));
});

app.get("/inventory", (req, res) => {
  res.json(inventory.map(makeItemResponse));
});

app.get("/inventory/:id", (req, res) => {
  const item = findItem(req.params.id);
  if (!item) {
    return res.status(404).send("Not found");
  }
  res.json(makeItemResponse(item));
});

app.put("/inventory/:id", (req, res) => {
  const item = findItem(req.params.id);
  if (!item) {
    return res.status(404).send("Not found");
  }

  const { name, description } = req.body;

  if (typeof name === "string") {
    item.name = name.trim();
  }
  if (typeof description === "string") {
    item.description = description.trim();
  }

  res.json(makeItemResponse(item));
});

app.get("/inventory/:id/photo", (req, res) => {
  const item = findItem(req.params.id);
  if (!item || !item.photo) {
    return res.status(404).send("Not found");
  }

  const filePath = path.join(options.cache, item.photo);

  if (!fs.existsSync(filePath)) {
    return res.status(404).send("Not found");
  }

  res.setHeader("Content-Type", "image/jpeg");
  res.sendFile(path.resolve(filePath));
});

app.put("/inventory/:id/photo", upload.single("photo"), (req, res) => {
  const item = findItem(req.params.id);
  if (!item) {
    return res.status(404).send("Not found");
  }

  if (!req.file) {
    return res.status(400).send("No photo uploaded");
  }

  item.photo = req.file.filename;
  res.json(makeItemResponse(item));
});

app.delete("/inventory/:id", (req, res) => {
  const id = Number(req.params.id);
  const index = inventory.findIndex((item) => item.id === id);

  if (index === -1) {
    return res.status(404).send("Not found");
  }

  const [removed] = inventory.splice(index, 1);
  res.json(makeItemResponse(removed));
});

app.get("/RegisterForm.html", (req, res) => {
  res.sendFile(path.resolve("RegisterForm.html"));
});

app.get("/SearchForm.html", (req, res) => {
  res.sendFile(path.resolve("SearchForm.html"));
});

app.post("/search", (req, res) => {
  const { id, has_photo, includePhoto } = req.body;

  const item = findItem(id);
  if (!item) {
    return res.status(404).send("Not found");
  }

  const includePhotoFlag = has_photo || includePhoto;

  const result = {
    id: item.id,
    name: item.name,
    description: item.description
  };

  if (includePhotoFlag) {
    result.photoUrl = `/inventory/${item.id}/photo`;
  }

  res.json(result);
});

const swaggerDocument = {
  openapi: "3.0.0",
  info: {
    title: "Inventory Service API",
    version: "1.0.0",
    description: "Simple inventory service for lab 6"
  },
  servers: [
    {
      url: `http://${options.host}:${options.port}`
    }
  ],
  paths: {
    "/register": {
      post: {
        summary: "Register new inventory item",
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                properties: {
                  inventory_name: { type: "string" },
                  description: { type: "string" },
                  photo: {
                    type: "string",
                    format: "binary"
                  }
                },
                required: ["inventory_name"]
              }
            }
          }
        },
        responses: {
          201: {
            description: "Created"
          },
          400: {
            description: "Bad Request"
          }
        }
      }
    },
    "/inventory": {
      get: {
        summary: "Get all inventory items",
        responses: {
          200: {
            description: "OK"
          }
        }
      }
    },
    "/inventory/{id}": {
      get: {
        summary: "Get inventory item by ID",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "integer" }
          }
        ],
        responses: {
          200: { description: "OK" },
          404: { description: "Not Found" }
        }
      },
      put: {
        summary: "Update inventory item",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "integer" }
          }
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  description: { type: "string" }
                }
              }
            }
          }
        },
        responses: {
          200: { description: "OK" },
          404: { description: "Not Found" }
        }
      },
      delete: {
        summary: "Delete inventory item",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "integer" }
          }
        ],
        responses: {
          200: { description: "OK" },
          404: { description: "Not Found" }
        }
      }
    },
    "/inventory/{id}/photo": {
      get: {
        summary: "Get inventory photo",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "integer" }
          }
        ],
        responses: {
          200: { description: "OK" },
          404: { description: "Not Found" }
        }
      },
      put: {
        summary: "Update inventory photo",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "integer" }
          }
        ],
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                properties: {
                  photo: {
                    type: "string",
                    format: "binary"
                  }
                },
                required: ["photo"]
              }
            }
          }
        },
        responses: {
          200: { description: "OK" },
          404: { description: "Not Found" }
        }
      }
    },
    "/RegisterForm.html": {
      get: {
        summary: "HTML form for registration",
        responses: {
          200: { description: "OK" }
        }
      }
    },
    "/SearchForm.html": {
      get: {
        summary: "HTML form for search",
        responses: {
          200: { description: "OK" }
        }
      }
    },
    "/search": {
      post: {
        summary: "Search inventory item by ID",
        requestBody: {
          required: true,
          content: {
            "application/x-www-form-urlencoded": {
              schema: {
                type: "object",
                properties: {
                  id: { type: "integer" },
                  has_photo: { type: "string" },
                  includePhoto: { type: "string" }
                },
                required: ["id"]
              }
            }
          }
        },
        responses: {
          200: { description: "OK" },
          404: { description: "Not Found" }
        }
      }
    }
  }
};

app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

app.use((req, res) => {
  res.status(405).send("Method not allowed");
});

const port = Number(options.port);

app.listen(port, options.host, () => {
  console.log(`Server listening at http://${options.host}:${port}`);
});
