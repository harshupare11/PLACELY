
import 'dotenv/config';
import mongoose from 'mongoose';

async function testMongoDB() {
  try {
    const uri = process.env.MONGODB_URI;

    if (!uri) {
      throw new Error('MONGODB_URI is missing from .env');
    }

    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log('MongoDB connected successfully!');
    console.log('Database:', mongoose.connection.name);
    console.log('Host:', mongoose.connection.host);

  } catch (error) {
    console.error('MongoDB connection failed:', error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

testMongoDB();
