const { firmar, subir, sha256 } = require('../../src/infra/s3');

describe('firma AWS SigV4', () => {
  test('coincide con el ejemplo publicado por AWS (GET /test.txt con Range)', () => {
    // https://docs.aws.amazon.com/AmazonS3/latest/API/sig-v4-header-based-auth.html
    const auth = firmar({
      metodo: 'GET',
      url: new URL('https://examplebucket.s3.amazonaws.com/test.txt'),
      cabeceras: {
        host: 'examplebucket.s3.amazonaws.com',
        range: 'bytes=0-9',
        'x-amz-content-sha256': sha256(''),
        'x-amz-date': '20130524T000000Z',
      },
      region: 'us-east-1',
      llaveId: 'AKIAIOSFODNN7EXAMPLE',
      secreto: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    });
    expect(auth).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, '
      + 'SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, '
      + 'Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41'
    );
  });
});

describe('subir', () => {
  test('PUT path-style con firma y hash del cuerpo', async () => {
    const fetchImpl = jest.fn(async () => ({ ok: true }));
    const url = await subir({
      endpoint: 'https://cuenta.r2.cloudflarestorage.com/',
      bucket: 'vaivet-respaldos',
      llave: 'vaivet_x.sql.gz',
      cuerpo: Buffer.from('hola'),
      tipo: 'application/gzip',
      llaveId: 'id', secreto: 'secreto',
      fetchImpl,
      ahora: new Date('2026-11-29T09:00:00Z'),
    });
    expect(url).toBe('https://cuenta.r2.cloudflarestorage.com/vaivet-respaldos/vaivet_x.sql.gz');
    const [, opciones] = fetchImpl.mock.calls[0];
    expect(opciones.method).toBe('PUT');
    expect(opciones.headers['x-amz-date']).toBe('20261129T090000Z');
    expect(opciones.headers['x-amz-content-sha256']).toBe(sha256(Buffer.from('hola')));
    expect(opciones.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=id\/20261129\/auto\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
  });

  test('error del bucket se reporta con el status', async () => {
    const fetchImpl = jest.fn(async () => ({ ok: false, status: 403, text: async () => 'AccessDenied' }));
    await expect(subir({
      endpoint: 'https://x', bucket: 'b', llave: 'k', cuerpo: 'x', llaveId: 'i', secreto: 's', fetchImpl,
    })).rejects.toThrow(/403: AccessDenied/);
  });
});
