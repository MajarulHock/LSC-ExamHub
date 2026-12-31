const prisma = require('../src/config/database');

async function seedBookParts() {
  console.log('Enriching study materials and questions with Part structures...');

  // Update Materials
  const materialsUpdates = [
    {
      id: 1,
      title: 'Part 1: Complete Handbook on TCP/IP Protocol Suite & OSI 7-Layer Model',
      description: 'Comprehensive chapter guide covering network topology, packet framing, routing protocols, and layer comparisons.',
      topic: 'Part 1: Internet Architecture & TCP/IP Protocols',
      classLevel: 'Class 5',
      courseId: 1,
      subjectId: 1,
      chapterId: 1,
      type: 'PDF',
      fileSize: 4823449,
    },
    {
      id: 2,
      title: 'Part 2: HTML5 Semantic Web Architecture & Form Validation Reference',
      description: 'Definitive guide to modern semantic tags, canvas elements, accessibility requirements, and responsive viewport rules.',
      topic: 'Part 2: HTML5 Semantic Elements & Web Standards',
      classLevel: 'Class 5',
      courseId: 1,
      subjectId: 2,
      chapterId: 2,
      type: 'PDF',
      fileSize: 3145728,
    },
    {
      id: 3,
      title: 'Part 3: Relational Database Architecture & SQL Practical Handbook',
      description: 'Core concepts in relational schemas, third normal form (3NF), indexing strategies, and multi-table joins.',
      topic: 'Part 3: Database Management Systems & SQL Queries',
      classLevel: 'Class 5',
      courseId: 1,
      type: 'DOCUMENT',
      fileSize: 5242880,
    },
    {
      id: 4,
      title: 'Part 1: Mathematics & Linear Algebra Foundations for Machine Learning',
      description: 'Essential linear transformations, eigenvalues, gradient descent calculations, and vector dot products for AI.',
      topic: 'Part 1: Vectors, Matrices & Calculus Essentials',
      classLevel: 'Class 10',
      courseId: 2,
      type: 'PDF',
      fileSize: 6291456,
    },
    {
      id: 5,
      title: 'Part 2: Supervised Learning, Classification & Regression Models',
      description: 'Supervised predictive modeling, decision trees, random forests, hyperparameter optimization with Cross-Validation.',
      topic: 'Part 2: Scikit-Learn & Predictive Modeling',
      classLevel: 'Class 10',
      courseId: 2,
      type: 'PDF',
      fileSize: 7340032,
    },
    {
      id: 6,
      title: 'Part 3: Deep Neural Networks, Backpropagation & PyTorch Manual',
      description: 'Building multi-layer perceptrons, forward propagation, loss calculations, Adam optimizer, and PyTorch tensors.',
      topic: 'Part 3: Neural Networks & Deep Learning',
      classLevel: 'Class 10',
      courseId: 2,
      type: 'PDF',
      fileSize: 8388608,
    },
    {
      id: 7,
      title: 'Part 4: Natural Language Processing & Transformer Foundation Models',
      description: 'Self-attention mechanisms, positional encodings, tokenization pipelines, and LLM fine-tuning techniques.',
      topic: 'Part 4: NLP & Transformer Architecture',
      classLevel: 'Class 10',
      courseId: 2,
      type: 'DOCUMENT',
      fileSize: 4194304,
    },
  ];

  for (const m of materialsUpdates) {
    try {
      await prisma.courseMaterial.update({
        where: { id: m.id },
        data: {
          title: m.title,
          description: m.description,
          topic: m.topic,
          classLevel: m.classLevel,
          courseId: m.courseId,
          subjectId: m.subjectId || null,
          chapterId: m.chapterId || null,
          type: m.type,
          fileSize: m.fileSize,
        },
      });
      console.log(`Updated material ${m.id}: ${m.title}`);
    } catch (e) {
      console.error(`Error updating material ${m.id}:`, e.message);
    }
  }

  // Update Questions
  const questionsUpdates = [
    {
      id: 1,
      courseId: 1,
      classLevel: 'Class 5',
      topic: 'Part 1: Internet Architecture & TCP/IP Protocols',
      questionText: 'Which layer of the OSI 7-Layer Reference Model is responsible for end-to-end reliability and packet sequencing?',
    },
    {
      id: 2,
      courseId: 1,
      classLevel: 'Class 5',
      topic: 'Part 1: Internet Architecture & TCP/IP Protocols',
      questionText: 'What is the default port number utilized for secure, encrypted HTTP over TLS/SSL communications?',
    },
    {
      id: 3,
      courseId: 1,
      classLevel: 'Class 5',
      topic: 'Part 2: HTML5 Semantic Elements & Web Standards',
      questionText: 'Which HTML5 semantic element is most appropriate for enclosing independent, self-contained syndicatable content?',
    },
    {
      id: 4,
      courseId: 1,
      classLevel: 'Class 5',
      topic: 'Part 2: HTML5 Semantic Elements & Web Standards',
      questionText: 'Which attribute in an HTML5 form input field ensures that user input cannot be left blank during submission?',
    },
    {
      id: 5,
      courseId: 1,
      classLevel: 'Class 5',
      topic: 'Part 3: Database Management Systems & SQL Queries',
      questionText: 'Which SQL clause is utilized in relational databases to filter grouped aggregation results created by GROUP BY?',
    },
    {
      id: 6,
      courseId: 1,
      classLevel: 'Class 5',
      topic: 'Part 3: Database Management Systems & SQL Queries',
      questionText: 'Explain the ACID properties in relational database management systems and why they are vital for financial transactions.',
    },
    {
      id: 7,
      courseId: 1,
      classLevel: 'Class 5',
      topic: 'Part 1: Internet Architecture & TCP/IP Protocols',
      questionText: 'In IPv4 networking, what is the maximum number of usable host addresses in a subnet with a /24 CIDR prefix?',
    },
  ];

  for (const q of questionsUpdates) {
    try {
      await prisma.question.update({
        where: { id: q.id },
        data: {
          courseId: q.courseId,
          classLevel: q.classLevel,
          topic: q.topic,
          questionText: q.questionText,
        },
      });
      console.log(`Updated question ${q.id}: ${q.topic}`);
    } catch (e) {
      console.error(`Error updating question ${q.id}:`, e.message);
    }
  }

  console.log('Book parts seeding completed successfully.');
  process.exit(0);
}

seedBookParts().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
