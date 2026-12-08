import { NextResponse } from 'next/server';
import { SignJWT, importPKCS8 } from 'jose';

// MapKit JS needs a short-lived, server-signed token (ES256) so Apple can
// authorize the map. The private key never leaves the server.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const teamId = process.env.APPLE_TEAM_ID;
  const keyId = process.env.MAPKIT_KEY_ID;
  // The .p8 private key contents. When stored as a single-line env var,
  // newlines are often escaped as "\n" — restore them before importing.
  const privateKeyRaw = process.env.MAPKIT_PRIVATE_KEY;

  if (!teamId || !keyId || !privateKeyRaw) {
    return NextResponse.json(
      { error: 'MapKit is not configured yet.' },
      { status: 503 }
    );
  }

  try {
    const pem = privateKeyRaw.replace(/\\n/g, '\n');
    const key = await importPKCS8(pem, 'ES256');

    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: keyId, typ: 'JWT' })
      .setIssuer(teamId)
      .setIssuedAt()
      .setExpirationTime('20m')
      .sign(key);

    return new NextResponse(token, {
      headers: {
        'Content-Type': 'text/plain',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('MapKit token generation failed:', err);
    return NextResponse.json(
      { error: 'Failed to generate MapKit token.' },
      { status: 500 }
    );
  }
}
