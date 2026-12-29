import Link from 'next/link';
import acceptance from '@/generated/acceptance.json';
import { pins } from '@/lib/site-data';
import { gitConfig } from '@/lib/shared';

const repoUrl = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;
const dashboardUrl = acceptance.url ?? '/docs';
const cellClass: Record<string, string> = { GREEN: 'g', YELLOW: 'y', RED: 'r' };

// The steps of the example-android-pico job in .github/workflows/ci.yml, in its order.
const commands: [string, string][] = [
  ['yarn', ' install --frozen-lockfile'],
  ['bash', ' scripts/install-eskiuc.sh'],
  ['yarn', ' example:prebuild:android'],
  ['yarn', ' example:assemble:pico'],
  ['yarn', ' pico:artifact --json'],
];

const capabilities: { title: string; text: string; href: string }[] = [
  {
    title: 'Build for PICO from app.config.ts',
    text: 'The @expo-pico/core config plugin writes the manifest, the pico flavor and the launcher contract at prebuild.',
    href: '/docs/packages/core',
  },
  {
    title: 'Render with Viro on OpenXR',
    text: 'Passthrough and hand tracking go through the Viro OpenXR view. Foveation and haptics need the virocore fork.',
    href: '/docs/guides/viro-on-pico',
  },
  {
    title: 'Call PICO platform services',
    text: 'Account, purchases, subscriptions, achievements, leaderboards, social, rooms and push, each a Nitro Module.',
    href: '/docs/reference/pps-api-surface',
  },
  {
    title: 'Script the PICO CLI',
    text: 'yarn pico:* wraps the pinned PICO CLI with JSON output and fixed exit codes.',
    href: '/docs/automation/pico-cli',
  },
];

function Arrow({ size }: { size: number }) {
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {size === 16 ? <path d="M3 8h10M9 4l4 4-4 4" /> : <path d="M4 10h12M11 5l5 5-5 5" />}
    </svg>
  );
}

export default function HomePage() {
  const v = pins();
  const { total, green, yellow, red, rows } = acceptance;

  return (
    <div className="home">
      <main id="main">
        <section className="hero" aria-labelledby="home-title">
          <div className="wrap">
            <div className="say">
              <h1 id="home-title">Expo on&nbsp;PICO</h1>
              <p className="lede">Config plugins, Nitro Modules and Viro on&nbsp;OpenXR.</p>
              <p className="what">
                A set of packages that builds an Expo SDK {v.expoSdk} app for PICO headsets from
                app.config.ts. Config plugins write the Android project at prebuild, Nitro Modules
                bridge PICO platform services and the Spatial SDK, and Viro renders through OpenXR.
              </p>
              <div className="go">
                <Link className="btn solid" href="/docs/getting-started/quickstart">
                  Quick start
                  <Arrow size={16} />
                </Link>
                <Link className="btn line" href={dashboardUrl}>
                  Acceptance dashboard
                </Link>
              </div>
              <p className="truth">
                <strong>
                  CI builds all three Android flavors. Both live Mux scenes played on a headset;
                  full device and emulator acceptance is still pending.
                </strong>{' '}
                The packages are not on npm; they install from GitHub release branches.
              </p>
            </div>

            <figure className="code" aria-label="The commands CI runs to build the PICO APK">
              <header>
                <span>From a clean clone</span>
                <span>what CI runs</span>
              </header>
              <pre>
                <code>
                  {commands.map(([bin, rest]) => (
                    <span className="ln" key={bin + rest}>
                      <span className="p">$ </span>
                      <span className="k">{bin}</span>
                      {rest}
                    </span>
                  ))}
                </code>
              </pre>
              <figcaption>
                The steps of the example-android-pico CI job. The last one checks the APK&apos;s
                ABI, manifest, OpenXR loader and 16 KB alignment. None of them needs a headset.
              </figcaption>
            </figure>
          </div>
        </section>

        <section className="proof" aria-labelledby="status-title">
          <div className="wrap">
            <div className="proof-head">
              <h2 id="status-title">What is verified, and how</h2>
              <p>
                The {total} acceptance items, in order. Green means the code exists and its tests
                pass in CI. An item that needs a headset or the emulator stays yellow until a run is
                recorded.
              </p>
            </div>

            <figure
              className="gauge"
              aria-label={`Acceptance: ${green} of ${total} green, ${yellow} yellow, ${red} red`}
            >
              <ol className="cells">
                {rows.map((row) => (
                  <li className={cellClass[row.status]} key={row.n}>
                    <Link
                      href={dashboardUrl}
                      title={`${row.n}. ${row.item}: ${row.status.toLowerCase()}`}
                    >
                      <span aria-hidden="true">{row.n}</span>
                      <span className="sr-only">
                        {row.n}. {row.item}: {row.status.toLowerCase()}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
              <ul className="read">
                <li>
                  <b>
                    {green}
                    <i>of {total}</i>
                  </b>
                  <span>
                    <i className="sw g" aria-hidden="true" />
                    green <small>implemented and verified</small>
                  </span>
                </li>
                <li>
                  <b>
                    {yellow}
                    <i>of {total}</i>
                  </b>
                  <span>
                    <i className="sw y" aria-hidden="true" />
                    yellow <small>implemented but awaiting external validation</small>
                  </span>
                </li>
                <li>
                  <b>
                    {red}
                    <i>of {total}</i>
                  </b>
                  <span>
                    <i className="sw r" aria-hidden="true" />
                    red <small>incomplete or failing</small>
                  </span>
                </li>
              </ul>
            </figure>

            <div className="rule">
              <p>
                An emulator result is never hardware evidence. PICO OS 5 headsets and the PICO OS 6
                emulator are separate targets.
              </p>
              <Link className="more" href={dashboardUrl}>
                Read the evidence for each item
              </Link>
            </div>
            <p className="pins">
              Expo SDK {v.expoSdk} / React Native {v.reactNative} / Nitro Modules {v.nitro} /
              react-viro {v.reactViro} / PICO Spatial SDK {v.spatialSdk} / PICO CLI {v.picoCli}
            </p>

            <div className="lower">
              <div>
                <h3>What it does</h3>
                <ul className="paths">
                  {capabilities.map((c) => (
                    <li key={c.href}>
                      <Link href={c.href}>
                        <b>{c.title}</b>
                        <span>{c.text}</span>
                        <Arrow size={20} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>What each check proves</h3>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Check</th>
                      <th scope="col">What it proves</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">Built in CI</th>
                      <td>
                        The example app compiles and links for the mobile, quest and pico flavors on
                        a hosted Linux runner.
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">Unit-tested</th>
                      <td>
                        Jest, Node and JVM tests pass for the plugins, the bridges and the
                        automation scripts. No device is involved.
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">Not yet run</th>
                      <td>
                        Install, launch and every runtime call on a PICO OS 5 headset or the PICO OS
                        6 emulator.
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p className="note">
                  The emulator runs on Apple Silicon macOS 14 or later and on Windows, not Linux, so
                  no CI job starts it.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap">
          <span>expo-pico</span>
          <a href={repoUrl}>
            github.com/{gitConfig.user}/{gitConfig.repo}
          </a>
        </div>
      </footer>
    </div>
  );
}
