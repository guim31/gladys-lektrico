// -----------------------------------------------------------------------------
// A fake Lektrico device, for end-to-end tests: a real HTTP server on
// 127.0.0.1 speaking the local JSON-RPC API the way lektricowifi uses it.
//
//   GET  /rpc/<method>   the fixture's answer for that method (method names
//                        are case-insensitive, as the firmware mixes cases)
//   POST /rpc            { src, id, method, params } → { id, src, dst, result }
//
// Commands change the state like a charger would: charge.start → C,
// charge.stop → B_PAUSE, dynamic_current.set, app_config.set charger_locked.
// -----------------------------------------------------------------------------

import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

export function loadFixture(name) {
  const data = JSON.parse(
    readFileSync(new URL(`../fixtures/lektrico/${name}.json`, import.meta.url), 'utf8'),
  );
  delete data._source;
  return data;
}

export const FIXTURES = {
  available: '1p7k-available-1.44',
  charging: '1p7k-charging-1.45',
  threePhase: '3p22k-charging-1.45',
  error: '3p22k-error-1.45',
  em: 'em-1.15',
  threeEm: '3em-1.15',
};

/** @param {object} fixture method → answer (test/fixtures/lektrico) */
export async function startFakeLektrico(fixture) {
  const answers = new Map(
    Object.entries(structuredClone(fixture)).map(([method, body]) => [method.toLowerCase(), body]),
  );
  const device = {
    answers,
    requests: [],
    commands: [],
    /** Answer `{ result: false }` to every command. */
    refuseCommands: false,
    /** Answer HTML (another web server at this address). */
    notLektrico: false,
    get info() {
      return answers.get('charger_info.get');
    },
    setState(letter) {
      answers.get('charger_info.get').extended_charger_state = letter;
      answers.get('charger_info.get').charger_state = letter[0];
    },
    handle(method, url, body) {
      device.requests.push(`${method} ${url}`);
      if (device.notLektrico) {
        return { status: 200, body: '<html>router</html>' };
      }
      if (method === 'GET' && url.startsWith('/rpc/')) {
        const answer = answers.get(url.slice(5).toLowerCase());
        return answer ? { status: 200, body: answer } : { status: 404, body: '{"error":404}' };
      }
      if (method === 'POST' && url === '/rpc') {
        let request;
        try {
          request = JSON.parse(body);
        } catch {
          return { status: 400, body: '{"error":"bad json"}' };
        }
        device.commands.push(request);
        const dst = request.src;
        const reply = (result) => ({
          status: 200,
          body: { id: request.id, src: answers.get('device_id.get').device_id, dst, result },
        });
        if (device.refuseCommands) {
          return reply(false);
        }
        const info = answers.get('charger_info.get');
        switch (request.method) {
          case 'charge.start':
          case 'Charging_schedule.Override':
            device.setState('C');
            return reply(true);
          case 'charge.stop':
            device.setState('B_PAUSE');
            info.instant_power = 0;
            return reply(true);
          case 'dynamic_current.set':
            answers.get('dynamic_current.get').dynamic_current = request.params.dynamic_current;
            return reply(true);
          case 'app_config.set':
            answers.get('app_config.get')[request.params.config_key] = request.params.config_value;
            return reply(true);
          default:
            return { status: 200, body: { id: request.id, error: { code: -32601 } } };
        }
      }
      return { status: 404, body: 'Not found' };
    },
  };

  let port = 0;
  let server = null;

  async function listen() {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        const { status, body: answer } = device.handle(req.method, req.url, body);
        const isText = typeof answer === 'string';
        res.writeHead(status, {
          'content-type': isText && answer.startsWith('<') ? 'text/html' : 'application/json',
          // No keep-alive: a socket the fake destroys (power cut) while undici
          // still holds it makes Node 22's fetch throw after the test ended.
          connection: 'close',
        });
        res.end(isText ? answer : JSON.stringify(answer));
      });
    });
    await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
    port = server.address().port;
  }

  await listen();

  return Object.assign(device, {
    get host() {
      return `127.0.0.1:${port}`;
    },
    /** Power cut: the address stops answering (connection refused). */
    async powerOff() {
      // closeAllConnections, not socket.destroy(): Node 22's HTTP server
      // keeps a parser per tracked connection and throws later otherwise.
      const closed = new Promise((resolve) => server.close(resolve));
      server.closeAllConnections();
      await closed;
    },
    async powerOn() {
      await listen();
    },
    async close() {
      if (server.listening) {
        await device.powerOff();
      }
    },
  });
}
