import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const hash = await bcrypt.hash('testpass123', 12);

  const user1 = await prisma.user.findUnique({ where: { email: 'chelsea@example.com' } });
  if (!user1) {
    console.log('User 1 not found - create via signup first');
    return;
  }

  const user2 = await prisma.user.upsert({
    where: { email: 'partner@example.com' },
    update: {},
    create: {
      email: 'partner@example.com',
      passwordHash: hash,
      displayName: 'Alex',
      timezone: 'America/Los_Angeles',
    },
  });
  console.log('User 2:', user2.id);

  await prisma.pairing.deleteMany({});

  const pairing = await prisma.pairing.create({
    data: {
      userOneId: user1.id,
      userTwoId: user2.id,
      pairCode: 'BEAR42',
      status: 'active',
    },
  });
  console.log('Pairing:', pairing.id);

  await prisma.scheduleBlock.deleteMany({});
  await prisma.scheduleUpload.deleteMany({});

  const upload1 = await prisma.scheduleUpload.create({
    data: {
      userId: user1.id,
      imagePath: 'manual',
      uploadType: 'week',
      sourceTimezone: 'America/New_York',
      isActive: true,
      processingStatus: 'completed',
      processedAt: new Date(),
    },
  });

  await prisma.scheduleBlock.createMany({
    data: [
      { scheduleUploadId: upload1.id, userId: user1.id, dayOfWeek: 0, startTime: '09:00', endTime: '10:30', blockType: 'busy', title: 'Team standup' },
      { scheduleUploadId: upload1.id, userId: user1.id, dayOfWeek: 0, startTime: '14:00', endTime: '15:00', blockType: 'busy', title: 'Design review' },
      { scheduleUploadId: upload1.id, userId: user1.id, dayOfWeek: 1, startTime: '10:00', endTime: '11:30', blockType: 'busy', title: 'Sprint planning' },
      { scheduleUploadId: upload1.id, userId: user1.id, dayOfWeek: 1, startTime: '13:00', endTime: '14:00', blockType: 'busy', title: 'Lunch meeting' },
      { scheduleUploadId: upload1.id, userId: user1.id, dayOfWeek: 2, startTime: '09:00', endTime: '10:00', blockType: 'busy', title: '1:1 with manager' },
      { scheduleUploadId: upload1.id, userId: user1.id, dayOfWeek: 2, startTime: '15:00', endTime: '16:30', blockType: 'busy', title: 'Code review' },
      { scheduleUploadId: upload1.id, userId: user1.id, dayOfWeek: 3, startTime: '11:00', endTime: '12:00', blockType: 'busy', title: 'All hands' },
      { scheduleUploadId: upload1.id, userId: user1.id, dayOfWeek: 4, startTime: '09:00', endTime: '10:00', blockType: 'busy', title: 'Retro' },
      { scheduleUploadId: upload1.id, userId: user1.id, dayOfWeek: 4, startTime: '14:00', endTime: '16:00', blockType: 'busy', title: 'Deep work' },
    ],
  });

  const upload2 = await prisma.scheduleUpload.create({
    data: {
      userId: user2.id,
      imagePath: 'manual',
      uploadType: 'week',
      sourceTimezone: 'America/Los_Angeles',
      isActive: true,
      processingStatus: 'completed',
      processedAt: new Date(),
    },
  });

  await prisma.scheduleBlock.createMany({
    data: [
      { scheduleUploadId: upload2.id, userId: user2.id, dayOfWeek: 0, startTime: '08:00', endTime: '09:30', blockType: 'busy', title: 'Morning sync' },
      { scheduleUploadId: upload2.id, userId: user2.id, dayOfWeek: 0, startTime: '13:00', endTime: '14:30', blockType: 'busy', title: 'Product review' },
      { scheduleUploadId: upload2.id, userId: user2.id, dayOfWeek: 1, startTime: '09:00', endTime: '10:00', blockType: 'busy', title: 'Customer call' },
      { scheduleUploadId: upload2.id, userId: user2.id, dayOfWeek: 1, startTime: '14:00', endTime: '15:30', blockType: 'busy', title: 'Workshop' },
      { scheduleUploadId: upload2.id, userId: user2.id, dayOfWeek: 2, startTime: '10:00', endTime: '11:00', blockType: 'busy', title: 'Team sync' },
      { scheduleUploadId: upload2.id, userId: user2.id, dayOfWeek: 2, startTime: '15:00', endTime: '16:00', blockType: 'busy', title: 'Planning' },
      { scheduleUploadId: upload2.id, userId: user2.id, dayOfWeek: 3, startTime: '09:00', endTime: '10:30', blockType: 'busy', title: 'Strategy session' },
      { scheduleUploadId: upload2.id, userId: user2.id, dayOfWeek: 3, startTime: '13:00', endTime: '14:00', blockType: 'busy', title: 'Stakeholder update' },
      { scheduleUploadId: upload2.id, userId: user2.id, dayOfWeek: 4, startTime: '10:00', endTime: '11:30', blockType: 'busy', title: 'Demo prep' },
      { scheduleUploadId: upload2.id, userId: user2.id, dayOfWeek: 4, startTime: '15:00', endTime: '16:00', blockType: 'busy', title: 'Retrospective' },
    ],
  });

  console.log('Seed complete!');
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    prisma.$disconnect();
    process.exit(1);
  });
