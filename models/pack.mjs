/* Shrinks the finished models. Run after build.py, from this folder: node pack.mjs */
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const from = join(import.meta.dirname, "out"), to = join(import.meta.dirname, "..", "web", "public", "models");
const need = createRequire(join(import.meta.dirname, "..", "web", "package.json"));
const load = (name) => import(pathToFileURL(need.resolve(name)).href);
const { Logger, NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await load("@gltf-transform/extensions");
const { dedup, quantize, reorder, weld } = await load("@gltf-transform/functions");
const { MeshoptDecoder, MeshoptEncoder } = await load("meshoptimizer");

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
mkdirSync(to, { recursive: true });
/* Counted per node, because identical wheels end up sharing one mesh. */
const count = (doc) => doc.getRoot().listNodes().reduce((s, n) => s + (n.getMesh()?.listPrimitives().reduce((t, p) => t + p.getIndices().getCount() / 3, 0) ?? 0), 0);

for (const file of readdirSync(from).filter((f) => f.endsWith(".glb"))) {
  const doc = await io.read(join(from, file)), before = count(doc);
  await doc.transform(dedup({ keepUniqueNames: true }), weld(), reorder({ encoder: MeshoptEncoder, target: "size" }),
    quantize({ pattern: /^(POSITION|NORMAL|COLOR_0)$/, quantizePosition: 16, quantizeNormal: 8, quantizeColor: 8 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(join(to, file), doc);
  const after = count(await io.read(join(to, file)));
  if (after !== before) throw new Error(`${file} lost triangles: ${before} to ${after}`);
  console.log(file, `${(statSync(join(from, file)).size / 1e6).toFixed(2)} MB to ${(statSync(join(to, file)).size / 1e6).toFixed(2)} MB, ${after} triangles`);
}
