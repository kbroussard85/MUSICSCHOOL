import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getIAMProfile } from '@/lib/iam';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const { lutefishRoomUrl } = body;

    const profile = await getIAMProfile();
    // Allow directors, instructors, admins, or dev fallback
    if (profile && profile.role === 'STUDENT') {
      return NextResponse.json(
        { error: 'Unauthorized: Only band directors and instructors can configure room URLs' },
        { status: 403 }
      );
    }

    const updated = await prisma.rehearsalSession.update({
      where: { id },
      data: {
        lutefishRoomUrl: lutefishRoomUrl || null,
      },
    });

    return NextResponse.json({
      success: true,
      lutefishRoomUrl: updated.lutefishRoomUrl,
      updatedAt: updated.updatedAt,
    });
  } catch (error) {
    console.error('[API /api/rehearsals/[id]/lutefish-url] Error:', error);
    return NextResponse.json(
      { error: 'Failed to update Lutefish room URL' },
      { status: 500 }
    );
  }
}
