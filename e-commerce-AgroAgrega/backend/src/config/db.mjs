import { MongoClient } from 'mongodb';

const DATABASE_NAME = 'agroagrega';

let client;
let databasePromise;

export function getDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri?.trim()) {
    throw new Error('A variável de ambiente MONGODB_URI não está definida.');
  }

  if (!databasePromise) {
    const connectingClient = new MongoClient(uri);
    client = connectingClient;
    databasePromise = connectingClient.connect()
      .then(() => connectingClient.db(DATABASE_NAME))
      .catch((cause) => {
        if (client === connectingClient) {
          client = undefined;
          databasePromise = undefined;
        }
        throw new Error(`Não foi possível conectar ao MongoDB (${DATABASE_NAME}).`, { cause });
      });
  }

  return databasePromise;
}

export async function closeDatabase() {
  if (!client) return;
  const connectedClient = client;
  await connectedClient.close();
  if (client === connectedClient) {
    client = undefined;
    databasePromise = undefined;
  }
}
