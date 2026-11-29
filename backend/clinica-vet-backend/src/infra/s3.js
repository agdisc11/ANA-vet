const crypto = require('node:crypto');

/**
 * Subida a un bucket compatible con S3 (Cloudflare R2, Backblaze B2,
 * AWS S3…) con firma AWS Signature V4 hecha a mano: solo se necesita
 * un PUT para los respaldos y no vale la pena el SDK completo.
 * https://docs.aws.amazon.com/AmazonS3/latest/API/sig-v4-header-based-auth.html
 */
const sha256 = (dato) => crypto.createHash('sha256').update(dato).digest('hex');
const hmac = (llave, dato) => crypto.createHmac('sha256', llave).update(dato).digest();

/** Codificación de ruta de S3: todo menos A-Z a-z 0-9 - _ . ~ y la "/". */
const codificarRuta = (ruta) => ruta.split('/').map((p) => encodeURIComponent(p)
  .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)).join('/');

/**
 * Cabecera Authorization de SigV4.
 * @param {object} p
 * @param {string} p.metodo     'PUT', 'GET'…
 * @param {URL}    p.url
 * @param {Record<string,string>} p.cabeceras  incluye host, x-amz-date y x-amz-content-sha256
 * @param {string} p.region
 * @param {string} p.llaveId
 * @param {string} p.secreto
 */
function firmar({ metodo, url, cabeceras, region, llaveId, secreto, servicio = 's3' }) {
  const nombres = Object.keys(cabeceras).map((k) => k.toLowerCase()).sort();
  const valores = Object.fromEntries(Object.entries(cabeceras).map(([k, v]) => [k.toLowerCase(), String(v).trim()]));
  const firmadas = nombres.join(';');
  const consulta = [...url.searchParams.entries()]
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).sort().join('&');

  const canonica = [
    metodo,
    codificarRuta(decodeURIComponent(url.pathname)),
    consulta,
    nombres.map((n) => `${n}:${valores[n]}\n`).join(''),
    firmadas,
    valores['x-amz-content-sha256'],
  ].join('\n');

  const amzFecha = valores['x-amz-date'];
  const dia = amzFecha.slice(0, 8);
  const alcance = `${dia}/${region}/${servicio}/aws4_request`;
  const aFirmar = ['AWS4-HMAC-SHA256', amzFecha, alcance, sha256(canonica)].join('\n');
  const llave = hmac(hmac(hmac(hmac(`AWS4${secreto}`, dia), region), servicio), 'aws4_request');
  const firma = crypto.createHmac('sha256', llave).update(aFirmar).digest('hex');

  return `AWS4-HMAC-SHA256 Credential=${llaveId}/${alcance}, SignedHeaders=${firmadas}, Signature=${firma}`;
}

/**
 * Sube un archivo. Usa direcciones "path-style" (endpoint/bucket/llave),
 * que aceptan R2, B2 y S3.
 */
async function subir({ endpoint, bucket, llave, cuerpo, tipo = 'application/octet-stream', region = 'auto', llaveId, secreto, fetchImpl = fetch, ahora = new Date() }) {
  const url = new URL(`${endpoint.replace(/\/$/, '')}/${bucket}/${llave}`);
  const amzFecha = ahora.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const cabeceras = {
    host: url.host,
    'content-type': tipo,
    'x-amz-content-sha256': sha256(cuerpo),
    'x-amz-date': amzFecha,
  };
  const authorization = firmar({ metodo: 'PUT', url, cabeceras, region, llaveId, secreto });
  const { host, ...enviar } = cabeceras; // fetch pone el Host él mismo
  const res = await fetchImpl(url, { method: 'PUT', headers: { ...enviar, authorization }, body: cuerpo });
  if (!res.ok) throw new Error(`S3 respondió ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return url.toString();
}

module.exports = { firmar, subir, sha256 };
