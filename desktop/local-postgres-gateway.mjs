import { timingSafeEqual } from "node:crypto";
import { createServer } from "node:net";
import { PostgresConnection } from "pg-gateway";

export function createAuthenticatedPGliteServer(database, password) {
  const expectedPassword = Buffer.from(password);
  return createServer((socket) => {
    let connection;
    connection = new PostgresConnection(socket, {
      authMode: "cleartextPassword",
      serverVersion: "16.3 (ERP PGlite)",
      validateCredentials({ user, password: suppliedPassword }) {
        if (user !== "authenticator") return false;
        const supplied = Buffer.from(suppliedPassword);
        return (
          supplied.length === expectedPassword.length &&
          timingSafeEqual(supplied, expectedPassword)
        );
      },
      async onStartup() {
        await database.waitReady;
        return false;
      },
      async onMessage(data, { isAuthenticated }) {
        if (!isAuthenticated) return false;
        try {
          const { data: responseData } = await database.execProtocol(data, {
            throwOnError: false,
          });
          connection.sendData(responseData);
          return true;
        } catch (error) {
          socket.destroy(error);
          return true;
        }
      },
    });
    socket.once("error", () => connection.removeSocketHandlers(socket));
  });
}
