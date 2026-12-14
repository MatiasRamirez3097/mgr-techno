// Puente entre Claude (que corre en la PC con `claude -p`, ver run.cmd) y el sitio. Claude no lee
// .env.local: este script toma de ahí el token y hace los pedidos.
//
//   npx --no-install tsx tools/product-data-review/cli.ts next [cantidad]
//       Imprime en JSON los próximos productos a investigar (por defecto 10).
//   npx --no-install tsx tools/product-data-review/cli.ts submit <archivo.json> [--dry-run]
//       Sube lo investigado: { "reviews": [ ... ] } o directamente la lista. Con --dry-run sólo
//       valida el archivo, sin mandarlo.
//
// Variables (en .env.local): PRODUCT_DATA_REVIEW_TOKEN y, opcional, PRODUCT_DATA_REVIEW_URL.
import { readFile } from "node:fs/promises";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const DEFAULT_URL = "https://mgrtechno.com.ar/api/cron/product-data-review";

function config() {
    const token = process.env.PRODUCT_DATA_REVIEW_TOKEN;
    if (!token) throw new Error("Falta la variable PRODUCT_DATA_REVIEW_TOKEN en .env.local");
    return { token, url: process.env.PRODUCT_DATA_REVIEW_URL || DEFAULT_URL };
}

async function request(method: "GET" | "POST", query = "", body?: unknown) {
    const { token, url } = config();
    const res = await fetch(`${url}${query}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(60000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`El sitio respondió HTTP ${res.status}: ${data.error || "sin detalle"}`);
    return data;
}

async function next(limitArg?: string) {
    const limit = Number(limitArg) || 10;
    const { products } = await request("GET", `?limit=${limit}`);
    console.log(JSON.stringify(products, null, 2));
    if (products.length === 0) console.error("No quedan productos por revisar.");
}

async function submit(file?: string, dryRun = false) {
    if (!file) throw new Error("Indicá el archivo: submit <archivo.json>");
    const parsed = JSON.parse(await readFile(file, "utf8"));
    const body = Array.isArray(parsed) ? { reviews: parsed } : parsed;

    const { submitProductDataReviewsSchema } = await import("@/lib/validators/productDataReviewSchema");
    const check = submitProductDataReviewsSchema.safeParse(body);
    if (!check.success) {
        const issues = check.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
        throw new Error(`El archivo no es válido:\n${issues}`);
    }
    if (dryRun) {
        console.log(`OK (--dry-run): ${check.data.reviews.length} productos válidos, no se mandó nada.`);
        return;
    }

    const { results } = await request("POST", "", body);
    for (const r of results as { productId: string; status: string; changedFields: string[] }[]) {
        console.log(`${r.productId}: ${r.status}${r.changedFields.length ? ` (${r.changedFields.join(", ")})` : ""}`);
    }
}

const [command, ...args] = process.argv.slice(2);
const run =
    command === "next"
        ? next(args[0])
        : command === "submit"
          ? submit(args.find((a) => !a.startsWith("--")), args.includes("--dry-run"))
          : Promise.reject(new Error("Comandos: next [cantidad] | submit <archivo.json> [--dry-run]"));

run.catch((error) => {
    console.error("ERROR:", error instanceof Error ? error.message : error);
    process.exit(1);
});
