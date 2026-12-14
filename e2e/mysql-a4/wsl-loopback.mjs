import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';

// Relay raw TCP through WSL stdio instead of its automatic localhost forwarder.
// MySql.Data still negotiates TLS directly with MySQL and verifies the CA.
const relay = `
import os
import selectors
import socket
import sys

with socket.create_connection(("127.0.0.1", int(sys.argv[1]))) as upstream:
    with selectors.DefaultSelector() as ready:
        ready.register(0, selectors.EVENT_READ)
        ready.register(upstream, selectors.EVENT_READ)
        while True:
            for key, _ in ready.select():
                if key.fileobj == 0:
                    data = os.read(0, 65536)
                    if data:
                        upstream.sendall(data)
                    else:
                        ready.unregister(0)
                        upstream.shutdown(socket.SHUT_WR)
                else:
                    data = upstream.recv(65536)
                    if not data:
                        sys.exit(0)
                    sys.stdout.buffer.write(data)
                    sys.stdout.buffer.flush()
`;

export async function startWslLoopback(targetPort) {
  const sockets = new Set();
  const server = createServer(socket => {
    const child = spawn('wsl', ['--exec', 'python3', '-c', relay, String(targetPort)], {
      windowsHide: true, stdio: ['pipe', 'pipe', 'ignore']
    });
    sockets.add(socket);
    socket.once('close', () => {
      sockets.delete(socket);
      child.stdin.destroy();
      child.stdout.destroy();
      child.kill();
    });
    socket.on('error', () => socket.destroy());
    child.stdin.on('error', () => socket.destroy());
    child.on('error', () => socket.destroy());
    child.stdout.on('error', () => socket.destroy());
    socket.pipe(child.stdin);
    child.stdout.pipe(socket);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    port: server.address().port,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  };
}
