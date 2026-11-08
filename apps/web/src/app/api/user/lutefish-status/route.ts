import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getIAMProfile } from '@/lib/iam';

export async function PATCH(req: NextRequest) {
  try {
    const profile = await getIAMProfile();
    if (!profile) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { hasLutefishDevice, lutefishUsername } = body;

    const verifiedAt = hasLutefishDevice ? new Date() : null;

    if (profile.role === 'STUDENT') {
      const updated = await prisma.student.update({
        where: { id: profile.id },
        data: {
          hasLutefishDevice: Boolean(hasLutefishDevice),
          ...(lutefishUsername !== undefined ? { lutefishUsername } : {}),
          lutefishVerifiedAt: verifiedAt,
        },
        select: {
          id: true,
          hasLutefishDevice: true,
          lutefishUsername: true,
          lutefishVerifiedAt: true,
        },
      });

      return NextResponse.json({ success: true, profile: updated });
    } else {
      const updated = await prisma.staff.update({
        where: { id: profile.id },
        data: {
          hasLutefishDevice: Boolean(hasLutefishDevice),
          ...(lutefishUsername !== undefined ? { lutefishUsername } : {}),
          lutefishVerifiedAt: verifiedAt,
        },
        select: {
          id: true,
          hasLutefishDevice: true,
          lutefishUsername: true,
          lutefishVerifiedAt: true,
        },
      });

      return NextResponse.json({ success: true, profile: updated });
    }
  } catch (error) {
    console.error('[API /api/user/lutefish-status] Error:', error);
    return NextResponse.json(
      { error: 'Failed to update Lutefish hardware status' },
      { status: 500 }
    );
  }
}
