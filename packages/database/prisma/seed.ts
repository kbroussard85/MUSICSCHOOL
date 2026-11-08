import {
  PrismaClient,
  StaffRole,
  LessonStatus,
  LessonType,
  SubscriptionTierType,
  SkillStatus,
} from '@prisma/client';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

function hashEmail(email: string): string {
  return crypto.createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

async function main() {
  console.log('🎸 [NXT STAGE MUSIC] Seeding database...');

  // 1. SEED HUBS
  console.log('🏢 Seeding regional hubs...');
  const westminsterHub = await prisma.hub.upsert({
    where: { id: 'hub-westminster-01' },
    update: {
      name: 'NXT Stage Westminster Hub',
      city: 'Westminster',
      address: '10450 Melody Dr, Westminster, CO 80234',
    },
    create: {
      id: 'hub-westminster-01',
      name: 'NXT Stage Westminster Hub',
      city: 'Westminster',
      address: '10450 Melody Dr, Westminster, CO 80234',
    },
  });

  const broomfieldHub = await prisma.hub.upsert({
    where: { id: 'hub-broomfield-02' },
    update: {
      name: 'NXT Stage Broomfield Hub',
      city: 'Broomfield',
      address: '8800 Wadsworth Blvd, Broomfield, CO 80021',
    },
    create: {
      id: 'hub-broomfield-02',
      name: 'NXT Stage Broomfield Hub',
      city: 'Broomfield',
      address: '8800 Wadsworth Blvd, Broomfield, CO 80021',
    },
  });

  const thorntonHub = await prisma.hub.upsert({
    where: { id: 'hub-thornton-03' },
    update: {
      name: 'NXT Stage Thornton Hub',
      city: 'Thornton',
      address: '12000 Washington St, Thornton, CO 80241',
    },
    create: {
      id: 'hub-thornton-03',
      name: 'NXT Stage Thornton Hub',
      city: 'Thornton',
      address: '12000 Washington St, Thornton, CO 80241',
    },
  });

  // 2. SEED SUBSCRIPTION TIERS
  console.log('💳 Seeding subscription tiers...');
  const tierBasic = await prisma.subscriptionTier.upsert({
    where: { type: SubscriptionTierType.BASIC_ACCESS },
    update: {
      name: 'Basic Access',
      slug: 'basic-access',
      monthlyPrice: 49.0,
      description: 'Digital curriculum vault, practice room booking credits, and community access.',
      features: [
        'Complete Video & Tab Vault access',
        'Interactive Metronome & Tuner tools',
        'Community Bulletin & Forum access',
        '1 monthly practice room credit',
      ],
      maxShowsPerYear: 0,
      weeklyPrivateLessons: 0,
      bandRehearsalsCount: 0,
      vaultAccess: true,
      lutefishAccess: false,
    },
    create: {
      type: SubscriptionTierType.BASIC_ACCESS,
      name: 'Basic Access',
      slug: 'basic-access',
      monthlyPrice: 49.0,
      description: 'Digital curriculum vault, practice room booking credits, and community access.',
      features: [
        'Complete Video & Tab Vault access',
        'Interactive Metronome & Tuner tools',
        'Community Bulletin & Forum access',
        '1 monthly practice room credit',
      ],
      maxShowsPerYear: 0,
      weeklyPrivateLessons: 0,
      bandRehearsalsCount: 0,
      vaultAccess: true,
      lutefishAccess: false,
    },
  });

  const tierLiveBand = await prisma.subscriptionTier.upsert({
    where: { type: SubscriptionTierType.LIVE_BAND },
    update: {
      name: 'Live Band Experience',
      slug: 'live-band',
      monthlyPrice: 149.0,
      description: 'Weekly 90-minute live band rehearsal, seasonal concert showcases, and stage coaching.',
      features: [
        'Weekly 90-min directed band rehearsals',
        '4 Main Stage Concert Showcases per year',
        'Director setlist charts & multi-track stems',
        'Full Vault access',
      ],
      maxShowsPerYear: 4,
      weeklyPrivateLessons: 0,
      bandRehearsalsCount: 1,
      vaultAccess: true,
      lutefishAccess: true,
    },
    create: {
      type: SubscriptionTierType.LIVE_BAND,
      name: 'Live Band Experience',
      slug: 'live-band',
      monthlyPrice: 149.0,
      description: 'Weekly 90-minute live band rehearsal, seasonal concert showcases, and stage coaching.',
      features: [
        'Weekly 90-min directed band rehearsals',
        '4 Main Stage Concert Showcases per year',
        'Director setlist charts & multi-track stems',
        'Full Vault access',
      ],
      maxShowsPerYear: 4,
      weeklyPrivateLessons: 0,
      bandRehearsalsCount: 1,
      vaultAccess: true,
      lutefishAccess: true,
    },
  });

  const tierOnline = await prisma.subscriptionTier.upsert({
    where: { type: SubscriptionTierType.ONLINE_LESSONS },
    update: {
      name: 'Virtual Masterclass',
      slug: 'online-lessons',
      monthlyPrice: 179.0,
      description: 'Weekly 45-minute 1-on-1 virtual private lesson with verified instructors and HD multi-angle audio/video.',
      features: [
        '4 x 45-min one-on-one virtual lessons monthly',
        'Personalized practice logs & video critiques',
        'Complete Vault & digital masterclasses',
        'Direct instructor messaging',
      ],
      maxShowsPerYear: 0,
      weeklyPrivateLessons: 1,
      bandRehearsalsCount: 0,
      vaultAccess: true,
      lutefishAccess: true,
    },
    create: {
      type: SubscriptionTierType.ONLINE_LESSONS,
      name: 'Virtual Masterclass',
      slug: 'online-lessons',
      monthlyPrice: 179.0,
      description: 'Weekly 45-minute 1-on-1 virtual private lesson with verified instructors and HD multi-angle audio/video.',
      features: [
        '4 x 45-min one-on-one virtual lessons monthly',
        'Personalized practice logs & video critiques',
        'Complete Vault & digital masterclasses',
        'Direct instructor messaging',
      ],
      maxShowsPerYear: 0,
      weeklyPrivateLessons: 1,
      bandRehearsalsCount: 0,
      vaultAccess: true,
      lutefishAccess: true,
    },
  });

  const tierPerformancePro = await prisma.subscriptionTier.upsert({
    where: { type: SubscriptionTierType.PERFORMANCE_PRO },
    update: {
      name: 'Performance Pro Pass',
      slug: 'performance-pro',
      monthlyPrice: 249.0,
      description: 'The premier all-access tier: weekly live band coaching + weekly 1-on-1 private lessons + VIP studio sessions.',
      features: [
        'Weekly live band rehearsals & seasonal showcases',
        'Weekly 1-on-1 private lesson with master instructor',
        'Multi-track studio recording sessions',
        'VIP gear checkout & lutefish DAW access',
        'Priority showcase headliner slots',
      ],
      maxShowsPerYear: 4,
      weeklyPrivateLessons: 1,
      bandRehearsalsCount: 1,
      vaultAccess: true,
      lutefishAccess: true,
    },
    create: {
      type: SubscriptionTierType.PERFORMANCE_PRO,
      name: 'Performance Pro Pass',
      slug: 'performance-pro',
      monthlyPrice: 249.0,
      description: 'The premier all-access tier: weekly live band coaching + weekly 1-on-1 private lessons + VIP studio sessions.',
      features: [
        'Weekly live band rehearsals & seasonal showcases',
        'Weekly 1-on-1 private lesson with master instructor',
        'Multi-track studio recording sessions',
        'VIP gear checkout & lutefish DAW access',
        'Priority showcase headliner slots',
      ],
      maxShowsPerYear: 4,
      weeklyPrivateLessons: 1,
      bandRehearsalsCount: 1,
      vaultAccess: true,
      lutefishAccess: true,
    },
  });

  // 3. SEED STAFF MEMBERS
  console.log('👥 Seeding academy staff...');
  const directorAlex = await prisma.staff.upsert({
    where: { email: 'director@nxtstage.com' },
    update: {
      name: 'Alex Turner',
      firstName: 'Alex',
      lastName: 'Turner',
      role: StaffRole.DIRECTOR,
      hourlyRate: 35.0,
      isActive: true,
      hubId: westminsterHub.id,
      hasLutefishDevice: true,
      lutefishUsername: 'alex_turner',
      lutefishVerifiedAt: new Date(),
    },
    create: {
      userId: 'auth0|director-alex-001',
      email: 'director@nxtstage.com',
      name: 'Alex Turner',
      firstName: 'Alex',
      lastName: 'Turner',
      role: StaffRole.DIRECTOR,
      hourlyRate: 35.0,
      isActive: true,
      hubId: westminsterHub.id,
      hasLutefishDevice: true,
      lutefishUsername: 'alex_turner',
      lutefishVerifiedAt: new Date(),
    },
  });

  const instructorMaya = await prisma.staff.upsert({
    where: { email: 'maya@nxtstage.com' },
    update: {
      name: 'Maya Chen',
      firstName: 'Maya',
      lastName: 'Chen',
      role: StaffRole.INSTRUCTOR,
      hourlyRate: 28.0,
      isActive: true,
      hubId: westminsterHub.id,
    },
    create: {
      userId: 'auth0|instructor-maya-002',
      email: 'maya@nxtstage.com',
      name: 'Maya Chen',
      firstName: 'Maya',
      lastName: 'Chen',
      role: StaffRole.INSTRUCTOR,
      hourlyRate: 28.0,
      isActive: true,
      hubId: westminsterHub.id,
    },
  });

  const instructorMarcus = await prisma.staff.upsert({
    where: { email: 'marcus@nxtstage.com' },
    update: {
      name: 'Marcus Brody',
      firstName: 'Marcus',
      lastName: 'Brody',
      role: StaffRole.INSTRUCTOR,
      hourlyRate: 28.0,
      isActive: true,
      hubId: broomfieldHub.id,
    },
    create: {
      userId: 'auth0|instructor-marcus-003',
      email: 'marcus@nxtstage.com',
      name: 'Marcus Brody',
      firstName: 'Marcus',
      lastName: 'Brody',
      role: StaffRole.INSTRUCTOR,
      hourlyRate: 28.0,
      isActive: true,
      hubId: broomfieldHub.id,
    },
  });

  const adminJordan = await prisma.staff.upsert({
    where: { email: 'admin@nxtstage.com' },
    update: {
      name: 'Jordan Bell',
      firstName: 'Jordan',
      lastName: 'Bell',
      role: StaffRole.ADMIN,
      hourlyRate: 32.0,
      isActive: true,
      hubId: westminsterHub.id,
    },
    create: {
      userId: 'auth0|admin-jordan-004',
      email: 'admin@nxtstage.com',
      name: 'Jordan Bell',
      firstName: 'Jordan',
      lastName: 'Bell',
      role: StaffRole.ADMIN,
      hourlyRate: 32.0,
      isActive: true,
      hubId: westminsterHub.id,
    },
  });

  // 4. SEED INSTRUCTOR AVAILABILITIES
  console.log('⏰ Seeding instructor weekly availability slots...');
  await prisma.instructorAvailability.deleteMany({
    where: {
      instructorId: { in: [instructorMaya.id, instructorMarcus.id] },
    },
  });

  await prisma.instructorAvailability.createMany({
    data: [
      {
        instructorId: instructorMaya.id,
        hubId: westminsterHub.id,
        dayOfWeek: 1, // Monday
        startTime: '14:00',
        endTime: '18:00',
        isOnline: true,
        isActive: true,
      },
      {
        instructorId: instructorMaya.id,
        hubId: westminsterHub.id,
        dayOfWeek: 3, // Wednesday
        startTime: '15:00',
        endTime: '19:00',
        isOnline: true,
        isActive: true,
      },
      {
        instructorId: instructorMarcus.id,
        hubId: broomfieldHub.id,
        dayOfWeek: 2, // Tuesday
        startTime: '13:00',
        endTime: '17:00',
        isOnline: false,
        isActive: true,
      },
      {
        instructorId: instructorMarcus.id,
        hubId: broomfieldHub.id,
        dayOfWeek: 4, // Thursday
        startTime: '14:00',
        endTime: '18:00',
        isOnline: true,
        isActive: true,
      },
    ],
  });

  // 5. SEED BAND COHORTS
  console.log('🎸 Seeding live band cohorts...');
  const cohortOutlaws = await prisma.bandCohort.upsert({
    where: { id: 'cohort-electric-outlaws' },
    update: {
      name: 'The Electric Outlaws',
      ageGroup: '13-17',
      scheduleDay: 'Wednesday',
      scheduleSlot: '5:30 PM - 7:00 PM',
      hubId: westminsterHub.id,
      directorId: directorAlex.id,
      showcaseTheme: 'Hard Rock Anthems',
      showcaseVenue: 'The Bluebird Theater',
    },
    create: {
      id: 'cohort-electric-outlaws',
      name: 'The Electric Outlaws',
      ageGroup: '13-17',
      scheduleDay: 'Wednesday',
      scheduleSlot: '5:30 PM - 7:00 PM',
      hubId: westminsterHub.id,
      directorId: directorAlex.id,
      showcaseTheme: 'Hard Rock Anthems',
      showcaseVenue: 'The Bluebird Theater',
    },
  });

  const cohortEchoes = await prisma.bandCohort.upsert({
    where: { id: 'cohort-midnight-echoes' },
    update: {
      name: 'Midnight Echoes',
      ageGroup: '18+',
      scheduleDay: 'Thursday',
      scheduleSlot: '7:00 PM - 8:30 PM',
      hubId: broomfieldHub.id,
      directorId: directorAlex.id,
      showcaseTheme: 'Modern Alt-Rock',
      showcaseVenue: 'Gothic Theatre',
    },
    create: {
      id: 'cohort-midnight-echoes',
      name: 'Midnight Echoes',
      ageGroup: '18+',
      scheduleDay: 'Thursday',
      scheduleSlot: '7:00 PM - 8:30 PM',
      hubId: broomfieldHub.id,
      directorId: directorAlex.id,
      showcaseTheme: 'Modern Alt-Rock',
      showcaseVenue: 'Gothic Theatre',
    },
  });

  // 6. SEED SETLIST SONGS
  console.log('🎵 Seeding setlist songs...');
  await prisma.setlistSong.deleteMany({
    where: { cohortId: { in: [cohortOutlaws.id, cohortEchoes.id] } },
  });

  await prisma.setlistSong.createMany({
    data: [
      {
        cohortId: cohortOutlaws.id,
        title: 'Back in Black',
        artist: 'AC/DC',
        progress: 85,
      },
      {
        cohortId: cohortOutlaws.id,
        title: 'Everlong',
        artist: 'Foo Fighters',
        progress: 60,
      },
      {
        cohortId: cohortEchoes.id,
        title: 'Seven Nation Army',
        artist: 'The White Stripes',
        progress: 90,
      },
      {
        cohortId: cohortEchoes.id,
        title: 'Paralyzer',
        artist: 'Finger Eleven',
        progress: 75,
      },
    ],
  });

  // 7. SEED STUDENTS
  console.log('🎓 Seeding student profiles...');
  const leoEmail = 'leo.rivera@example.com';
  const studentLeo = await prisma.student.upsert({
    where: { userId: 'auth0|student-leo-001' },
    update: {
      firstName: 'Leo',
      lastName: 'Rivera',
      name: 'Leo Rivera',
      emailEncrypted: 'enc:aes256:leo_rivera_encrypted',
      emailHash: hashEmail(leoEmail),
      hubId: westminsterHub.id,
      cohortId: cohortOutlaws.id,
      subscriptionTierId: tierPerformancePro.id,
      subscriptionStatus: 'ACTIVE',
      instrument: 'Lead Guitar',
      age: 15,
      phone: '+1-303-555-0144',
      hasLutefishDevice: true,
      lutefishUsername: 'leorivera_rock',
      lutefishVerifiedAt: new Date(),
    },
    create: {
      userId: 'auth0|student-leo-001',
      firstName: 'Leo',
      lastName: 'Rivera',
      name: 'Leo Rivera',
      emailEncrypted: 'enc:aes256:leo_rivera_encrypted',
      emailHash: hashEmail(leoEmail),
      hubId: westminsterHub.id,
      cohortId: cohortOutlaws.id,
      subscriptionTierId: tierPerformancePro.id,
      subscriptionStatus: 'ACTIVE',
      instrument: 'Lead Guitar',
      age: 15,
      phone: '+1-303-555-0144',
      hasLutefishDevice: true,
      lutefishUsername: 'leorivera_rock',
      lutefishVerifiedAt: new Date(),
    },
  });

  const chloeEmail = 'chloe.bennett@example.com';
  const studentChloe = await prisma.student.upsert({
    where: { userId: 'auth0|student-chloe-002' },
    update: {
      firstName: 'Chloe',
      lastName: 'Bennett',
      name: 'Chloe Bennett',
      emailEncrypted: 'enc:aes256:chloe_bennett_encrypted',
      emailHash: hashEmail(chloeEmail),
      hubId: westminsterHub.id,
      cohortId: cohortOutlaws.id,
      subscriptionTierId: tierLiveBand.id,
      subscriptionStatus: 'ACTIVE',
      instrument: 'Bass Guitar',
      age: 16,
      phone: '+1-303-555-0155',
      hasLutefishDevice: true,
      lutefishUsername: 'chloebass',
      lutefishVerifiedAt: new Date(),
    },
    create: {
      userId: 'auth0|student-chloe-002',
      firstName: 'Chloe',
      lastName: 'Bennett',
      name: 'Chloe Bennett',
      emailEncrypted: 'enc:aes256:chloe_bennett_encrypted',
      emailHash: hashEmail(chloeEmail),
      hubId: westminsterHub.id,
      cohortId: cohortOutlaws.id,
      subscriptionTierId: tierLiveBand.id,
      subscriptionStatus: 'ACTIVE',
      instrument: 'Bass Guitar',
      age: 16,
      phone: '+1-303-555-0155',
      hasLutefishDevice: true,
      lutefishUsername: 'chloebass',
      lutefishVerifiedAt: new Date(),
    },
  });

  // Ensure band members are registered
  await prisma.bandMember.upsert({
    where: {
      studentId_cohortId: {
        studentId: studentLeo.id,
        cohortId: cohortOutlaws.id,
      },
    },
    update: {},
    create: {
      studentId: studentLeo.id,
      cohortId: cohortOutlaws.id,
    },
  });

  await prisma.bandMember.upsert({
    where: {
      studentId_cohortId: {
        studentId: studentChloe.id,
        cohortId: cohortOutlaws.id,
      },
    },
    update: {},
    create: {
      studentId: studentChloe.id,
      cohortId: cohortOutlaws.id,
    },
  });

  // 8. SEED CURRICULUM PROGRESS
  console.log('📈 Seeding curriculum milestones...');
  await prisma.curriculumProgress.upsert({
    where: {
      studentId_courseCode_skillName: {
        studentId: studentLeo.id,
        courseCode: 'GTR-201',
        skillName: 'Pentatonic Scale Fluency Across 5 Positions',
      },
    },
    update: {
      status: SkillStatus.MASTERED,
      verifiedByStaffId: instructorMaya.id,
      verifiedAt: new Date(),
    },
    create: {
      studentId: studentLeo.id,
      instrument: 'guitar',
      courseCode: 'GTR-201',
      skillName: 'Pentatonic Scale Fluency Across 5 Positions',
      status: SkillStatus.MASTERED,
      notes: 'Exceptional alternate picking and speed up to 135 BPM.',
      verifiedByStaffId: instructorMaya.id,
      verifiedAt: new Date(),
    },
  });

  await prisma.curriculumProgress.upsert({
    where: {
      studentId_courseCode_skillName: {
        studentId: studentLeo.id,
        courseCode: 'PRF-301',
        skillName: 'Stage Dynamic Control & Lead Solo Improvisation',
      },
    },
    update: {
      status: SkillStatus.IN_PROGRESS,
    },
    create: {
      studentId: studentLeo.id,
      instrument: 'guitar',
      courseCode: 'PRF-301',
      skillName: 'Stage Dynamic Control & Lead Solo Improvisation',
      status: SkillStatus.IN_PROGRESS,
      notes: 'Currently working on live pedal switching and audience engagement.',
    },
  });

  await prisma.curriculumProgress.upsert({
    where: {
      studentId_courseCode_skillName: {
        studentId: studentChloe.id,
        courseCode: 'BAS-102',
        skillName: 'Root-Fifth Groove Locking & Metronome Timing',
      },
    },
    update: {
      status: SkillStatus.COMPLETED,
      verifiedByStaffId: instructorMaya.id,
      verifiedAt: new Date(),
    },
    create: {
      studentId: studentChloe.id,
      instrument: 'bass',
      courseCode: 'BAS-102',
      skillName: 'Root-Fifth Groove Locking & Metronome Timing',
      status: SkillStatus.COMPLETED,
      notes: 'Locked into the drummer kick pattern solidly.',
      verifiedByStaffId: instructorMaya.id,
      verifiedAt: new Date(),
    },
  });

  // 9. SEED PRIVATE LESSONS
  console.log('📅 Seeding scheduled private lessons...');
  const nextLessonTime = new Date();
  nextLessonTime.setDate(nextLessonTime.getDate() + 3);
  nextLessonTime.setHours(16, 0, 0, 0);

  const existingLesson = await prisma.privateLesson.findFirst({
    where: {
      studentId: studentLeo.id,
      instructorId: instructorMaya.id,
    },
  });

  if (!existingLesson) {
    await prisma.privateLesson.create({
      data: {
        studentId: studentLeo.id,
        instructorId: instructorMaya.id,
        hubId: westminsterHub.id,
        scheduledAt: nextLessonTime,
        durationMinutes: 45,
        type: LessonType.ONLINE_STANDARD,
        status: LessonStatus.SCHEDULED,
        notes: 'Prepare the second solo of Everlong at 120 BPM.',
      },
    });
  }

  // 10. SEED GEAR & VAULT ITEMS
  console.log('🎸 Seeding gear catalog and vault items...');
  const gearItems = [
    {
      name: 'Fender Player Plus Stratocaster (HSS)',
      category: 'guitar',
      price: 1049.99,
      image: '/images/gear-strat.jpg',
      description: 'Versatile electric guitar with noiseless pickups, locking tuners, and satin neck.',
      stock: 4,
    },
    {
      name: 'Ampeg Rocket Bass RB-112 100W Combo',
      category: 'bass',
      price: 449.99,
      image: '/images/gear-ampeg.jpg',
      description: 'Classic Ampeg tone with Super Grit Technology overdrive circuit.',
      stock: 3,
    },
    {
      name: 'Roland TD-17KVX V-Drums Electronic Kit',
      category: 'drums',
      price: 1899.99,
      image: '/images/gear-roland.jpg',
      description: 'Acoustic-style mesh pads and natural high-hat action for live rehearsals.',
      stock: 2,
    },
  ];

  for (const item of gearItems) {
    const existing = await prisma.gearItem.findFirst({ where: { name: item.name } });
    if (!existing) {
      await prisma.gearItem.create({ data: item });
    }
  }

  const vaultItems = [
    {
      title: 'Mastering Rock Rhythm & Syncopation',
      artist: 'NXT Stage Masterclass Series',
      type: 'MASTERCLASS',
      category: 'guitar',
      url: 'https://vault.nxtstagemusic.com/masterclasses/rock-rhythm-101.mp4',
      description: 'Comprehensive 45-minute walkthrough of palm-muting, 16th-note grooves, and tempo control.',
    },
    {
      title: 'Everlong Lead & Rhythm Tablature',
      artist: 'Foo Fighters',
      type: 'TAB',
      category: 'guitar',
      url: 'https://vault.nxtstagemusic.com/tabs/everlong-full-band.pdf',
      description: 'Accurate full-band notation with Drop-D tuning cues and picking dynamics.',
    },
    {
      title: 'Basslines That Drive The Band',
      artist: 'Maya Chen',
      type: 'VIDEO',
      category: 'bass',
      url: 'https://vault.nxtstagemusic.com/video/basslines-drive-band.mp4',
      description: 'How to lock with the kick drum and create melodic bass fills without stepping on the vocal.',
    },
  ];

  for (const item of vaultItems) {
    const existing = await prisma.vaultItem.findFirst({ where: { title: item.title } });
    if (!existing) {
      await prisma.vaultItem.create({ data: item });
    }
  }

  // 11. SEED VAULT REPERTOIRE SONGS (Songsterr + YouTube Practice Engine)
  console.log('🎸 Seeding Vault Repertoire Songs with Songsterr & YouTube metadata...');
  const repertoireSongs = [
    {
      title: 'Everlong',
      artist: 'Foo Fighters',
      songsterrId: 86505,
      songsterrUrl: 'https://www.songsterr.com/a/wsa/foo-fighters-everlong-tab-s86505',
      youtubeVideoId: 'eBG7P-K-r1Y',
      tempoBpm: 158,
      tuning: 'Drop D',
      difficulty: 'Advanced',
      tracks: ['Lead Guitar', 'Rhythm Guitar', 'Bass', 'Drums', 'Vocals'],
    },
    {
      title: 'Back in Black',
      artist: 'AC/DC',
      songsterrId: 104,
      songsterrUrl: 'https://www.songsterr.com/a/wsa/ac-dc-back-in-black-tab-s104',
      youtubeVideoId: 'pAgnJDJN4VA',
      tempoBpm: 93,
      tuning: 'E Standard',
      difficulty: 'Intermediate',
      tracks: ['Lead Guitar', 'Rhythm Guitar', 'Bass', 'Drums', 'Vocals'],
    },
    {
      title: 'Seven Nation Army',
      artist: 'The White Stripes',
      songsterrId: 301,
      songsterrUrl: 'https://www.songsterr.com/a/wsa/the-white-stripes-seven-nation-army-tab-s301',
      youtubeVideoId: '0J2QdDbelmY',
      tempoBpm: 124,
      tuning: 'E Standard',
      difficulty: 'Beginner',
      tracks: ['Lead Guitar', 'Bass', 'Drums', 'Vocals'],
    },
    {
      title: 'Smells Like Teen Spirit',
      artist: 'Nirvana',
      songsterrId: 11,
      songsterrUrl: 'https://www.songsterr.com/a/wsa/nirvana-smells-like-teen-spirit-tab-s11',
      youtubeVideoId: 'hTWKbfoikeg',
      tempoBpm: 117,
      tuning: 'E Standard',
      difficulty: 'Intermediate',
      tracks: ['Lead Guitar', 'Bass', 'Drums', 'Vocals'],
    },
  ];

  for (const song of repertoireSongs) {
    const existing = await prisma.vaultSong.findFirst({
      where: {
        title: song.title,
        artist: song.artist,
      },
    });
    if (!existing) {
      await prisma.vaultSong.create({
        data: song,
      });
    }
  }

  // 12. SEED REHEARSAL SESSIONS & LUTEFISH LAUNCHPAD
  console.log('🎙️ Seeding Lutefish virtual rehearsal sessions...');
  const songs = await prisma.vaultSong.findMany();
  const everlong = songs.find((s) => s.title.includes('Everlong'));
  const backInBlack = songs.find((s) => s.title.includes('Back in Black'));
  const sevenNation = songs.find((s) => s.title.includes('Seven Nation Army'));

  const outlawsSongIds = [everlong?.id, backInBlack?.id].filter(Boolean) as string[];
  const echoesSongIds = [sevenNation?.id, backInBlack?.id].filter(Boolean) as string[];

  const now = new Date();
  const sessionStartTime = new Date(now.getTime() + 15 * 60 * 1000); // 15 mins from now
  const sessionEndTime = new Date(now.getTime() + 105 * 60 * 1000); // 1h45m duration

  await prisma.rehearsalSession.upsert({
    where: { id: 'session-outlaws-live-01' },
    update: {
      bandId: cohortOutlaws.id,
      title: 'Wednesday Main Stage Rehearsal: Hard Rock Anthems',
      startTime: sessionStartTime,
      endTime: sessionEndTime,
      isRemote: true,
      lutefishRoomUrl: 'https://app.lutefish.com/session/nxt-outlaws-live',
      notes: 'Focus on guitar solos for Everlong and dynamic breakdown in Back in Black. Ensure audio interface buffer is staging below 6ms latency.',
      setlistSongIds: outlawsSongIds,
    },
    create: {
      id: 'session-outlaws-live-01',
      bandId: cohortOutlaws.id,
      title: 'Wednesday Main Stage Rehearsal: Hard Rock Anthems',
      startTime: sessionStartTime,
      endTime: sessionEndTime,
      isRemote: true,
      lutefishRoomUrl: 'https://app.lutefish.com/session/nxt-outlaws-live',
      notes: 'Focus on guitar solos for Everlong and dynamic breakdown in Back in Black. Ensure audio interface buffer is staging below 6ms latency.',
      setlistSongIds: outlawsSongIds,
    },
  });

  await prisma.rehearsalSession.upsert({
    where: { id: 'session-echoes-live-02' },
    update: {
      bandId: cohortEchoes.id,
      title: 'Thursday Alt-Rock Studio Jam',
      startTime: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      endTime: new Date(now.getTime() + 25.5 * 60 * 60 * 1000),
      isRemote: true,
      lutefishRoomUrl: 'https://app.lutefish.com/session/nxt-echoes-jam',
      notes: 'Deep-dive rehearsal covering Seven Nation Army groove and tone staging.',
      setlistSongIds: echoesSongIds,
    },
    create: {
      id: 'session-echoes-live-02',
      bandId: cohortEchoes.id,
      title: 'Thursday Alt-Rock Studio Jam',
      startTime: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      endTime: new Date(now.getTime() + 25.5 * 60 * 60 * 1000),
      isRemote: true,
      lutefishRoomUrl: 'https://app.lutefish.com/session/nxt-echoes-jam',
      notes: 'Deep-dive rehearsal covering Seven Nation Army groove and tone staging.',
      setlistSongIds: echoesSongIds,
    },
  });

  console.log('✅ [NXT STAGE MUSIC] Database seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Database seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
