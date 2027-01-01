import { Fragment } from 'react';
import Link from 'next/link';
import acceptance from '@/generated/acceptance.json';
import { pins } from '@/lib/site-data';
import { gitConfig } from '@/lib/shared';
import { StackArt } from './stack-art';

const repoUrl = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;
const dashboardUrl = acceptance.url ?? '/docs';
const cellClass: Record<string, string> = { GREEN: 'g', YELLOW: 'y', RED: 'r' };
const sdkMap = '/docs/getting-started/pico-sdk';

// The three layers of the PICO SDK an app reaches through expo-pico. Each sample is taken from
// the package's README, so the home page shows the API as it is.
const layers: {
  id: string;
  label: string;
  title: string;
  text: string;
  href: string;
  path: string[];
  file: string;
  code: string[];
}[] = [
  {
    id: 'core',
    label: 'Build and device',
    title: 'Add the pico flavor and ask where you are running',
    text: 'The @expo-pico/core config plugin writes the pico product flavor, manifest and Gradle setup at prebuild, next to your phone build. Its getters are synchronous, so shared code can check the build, the device and the PICO OS version before it calls anything PICO-only.',
    href: '/docs/packages/core',
    path: ['app.config.ts', '@expo-pico/core', 'pico flavor'],
    file: 'app.config.ts and any component',
    code: [
      "plugins: [['@expo-pico/core', {",
      "  xrMode: 'pico-os5', // pico-swan for PICO OS 6",
      "  buildVariant: 'pico',",
      '}]]',
      '',
      "import { isPicoBuild, isPicoDevice, isPicoOsVersionAtLeast } from '@expo-pico/core';",
      '',
      "if (isPicoDevice() && isPicoOsVersionAtLeast('5.15')) {",
      '  // PICO-only code',
      '}',
    ],
  },
  {
    id: 'platform',
    label: 'Platform Service',
    title: 'Call the PICO Platform Service',
    text: 'Account, purchases, subscriptions, achievements, leaderboards, social, rooms and push each have a package. Each one holds PICO’s own client, such as PicoSignInClient or PicoIapClient, forwards your call to it and resolves a promise.',
    href: sdkMap,
    path: ['Your app', '@expo-pico/account', 'PicoSignInClient'],
    file: 'a screen in your app',
    code: [
      "import { getUserProfile, isAccountAvailable } from '@expo-pico/account';",
      "import { hasPlatformIdentity } from '@expo-pico/core';",
      '',
      'if (hasPlatformIdentity() && isAccountAvailable()) {',
      '  const profile = await getUserProfile();',
      '  // { userId, displayName?, avatarUrl? }',
      '}',
    ],
  },
  {
    id: 'spatial',
    label: 'Spatial SDK',
    title: 'Open windows and Full Space on PICO OS 6',
    text: '@expo-pico/spatial calls PICO Spatial SDK 6.3.4: WindowContainers through SpatialContainerManager, Full Space, window size, and eye and body tracking. A call that cannot run returns the reason instead of throwing.',
    href: '/docs/packages/spatial',
    path: ['Your app', '@expo-pico/spatial', 'SpatialContainerManager'],
    file: 'a PICO OS 6 build',
    code: [
      "import { openWindowContainer, requestFullSpace } from '@expo-pico/spatial';",
      '',
      "const result = openWindowContainer('tools', { tag: 'main' });",
      'if (!result.ok) console.warn(result.reason);',
      '',
      'await requestFullSpace(); // resolves when the OS answers Allowed',
    ],
  },
];

// Emulator first, then the headset, then the recorded acceptance run.
const steps: { title: string; text: string; cmd: string[] }[] = [
  {
    title: 'Try it on the PICO emulator',
    text: 'The PICO OS 6 emulator runs on Apple Silicon Macs. Build with the pico-swan XR mode and run the emulator acceptance.',
    cmd: [
      'PICO_XR_MODE=pico-swan yarn pico:build --prebuild',
      'yarn pico:acceptance:emulator --avd NAME --skip-build',
    ],
  },
  {
    title: 'Run it on a headset',
    text: 'A PICO 4 Ultra runs PICO OS 5, so it needs the pico-os5 build. Every device command takes the serial from pico:devices.',
    cmd: [
      'yarn pico:devices --select',
      'PICO_XR_MODE=pico-os5 yarn pico:build --prebuild',
      'yarn pico:run --device SERIAL --skip-build --xr-mode pico-os5',
    ],
  },
  {
    title: 'Record the evidence',
    text: 'The device acceptance installs, launches, scans the log and takes a screenshot. An emulator pass never counts as headset evidence.',
    cmd: ['yarn pico:acceptance:device --device SERIAL --skip-build --json'],
  },
];

const paths: { title: string; text: string; href: string }[] = [
  {
    title: 'See which PICO SDK each package calls',
    text: 'Package by package: the Maven artifact, the client class, and how it maps to expo-horizon-core.',
    href: sdkMap,
  },
  {
    title: 'Configure the plugin',
    text: 'Every @expo-pico/core option: XR mode, app ID and key, hardware declarations, panels and refresh rates.',
    href: '/docs/packages/core',
  },
  {
    title: 'Call PICO platform services',
    text: 'Account, purchases, subscriptions, achievements, leaderboards, social, rooms and push, each a Nitro Module.',
    href: '/docs/reference/pps-api-surface',
  },
  {
    title: 'Lay out windows on PICO OS 6',
    text: 'WindowContainers and Full Space with @expo-pico/spatial.',
    href: '/docs/guides/spatial-layout',
  },
  {
    title: 'Render with Viro on OpenXR',
    text: 'Scenes, passthrough, hand tracking and PICO’s own controller models go through the Viro OpenXR view.',
    href: '/docs/guides/viro-on-pico',
  },
  {
    title: 'Script the PICO CLI',
    text: 'yarn pico:* wraps the pinned PICO CLI with JSON output and fixed exit codes for CI.',
    href: '/docs/automation/pico-cli',
  },
];

function FlowDiagram({ path }: { path: string[] }) {
  const gap = 360 / Math.max(1, path.length - 1);
  return (
    <svg className="flow" viewBox="0 0 440 120" aria-hidden="true">
      <path d={`M40 60H${40 + gap * (path.length - 1)}`} className="wire" />
      {path.map((name, i) => (
        <g key={name} transform={`translate(${40 + gap * i} 60)`}>
          <path d="M-20 -6 0 -16 20 -6 0 4Z" className={i === 0 ? 'node me' : 'node'} />
          <path d="M-20 -6V2L0 12V4ZM20 -6V2L0 12V4Z" className="node-side" />
          <text y="38">{name}</text>
        </g>
      ))}
    </svg>
  );
}

export default function HomePage() {
  const v = pins();
  // The example pins react-viro to a commit of the fork; print that instead of the git URL.
  const viro = v.reactViro.startsWith('git')
    ? `fork @ ${v.reactViro.split('#')[1]?.slice(0, 7) ?? 'git'}`
    : v.reactViro;
  const { total, green, yellow, red, rows } = acceptance;

  return (
    <div className="home">
      <main id="main">
        <section className="hero" aria-labelledby="home-title">
          <div className="wrap">
            <div className="say">
              <p className="eyeline">
                Expo SDK {v.expoSdk} / React Native {v.reactNative} / Nitro Modules v1
              </p>
              <h1 id="home-title">Build Expo apps for PICO headsets</h1>
              <p className="intro">
                The PICO counterpart of expo-horizon-core. A config plugin adds a pico flavor next
                to your phone build, @expo-pico/core tells your code which device and OS it runs on,
                and one Nitro Module per PICO service calls PICO’s own Android SDK.
              </p>
              <div className="actions">
                <Link className="start" href="/docs/getting-started/quickstart">
                  Start the quick start
                </Link>
                <Link href={sdkMap}>See the PICO SDK map</Link>
                <Link href="/docs/getting-started/testing-on-pico">Test on PICO</Link>
              </div>
              <p className="truth">
                The example app runs on a PICO 4 Ultra headset, and CI builds it. The packages install from GitHub release
                branches, not npm.
              </p>
            </div>
            <div className="art">
              <StackArt />
            </div>
          </div>
        </section>

        <section className="lab" aria-labelledby="sdk-title">
          <div className="wrap">
            <div className="lab-title">
              <h2 id="sdk-title">The PICO SDK, from JavaScript</h2>
              <Link href={sdkMap}>See every package and the SDK it calls</Link>
            </div>
            <p className="lab-lede">
              Pick a layer. Each package calls PICO’s published Android SDK; none of it is
              reimplemented.
            </p>
            <div className="modes">
              <div className="choices" role="radiogroup" aria-label="SDK layer">
                {layers.map((m, i) => (
                  <label key={m.id} className="choice">
                    <input type="radio" name="layer" value={m.id} defaultChecked={i === 0} />
                    <span>{m.label}</span>
                  </label>
                ))}
              </div>
              {layers.map((m) => (
                <div key={m.id} className={`workspace mode-${m.id}`}>
                  <div className="stage">
                    <p className="live">Call path</p>
                    <FlowDiagram path={m.path} />
                    <h3>{m.title}</h3>
                    <p>{m.text}</p>
                    <Link className="more" href={m.href}>
                      Read the reference
                    </Link>
                  </div>
                  <div className="snippet">
                    <div className="snippet-head">
                      <span>{m.file}</span>
                    </div>
                    <pre className="source">
                      <code>
                        {m.code.map((line, i) => (
                          <span className={line.trim().startsWith('//') ? 'ln p' : 'ln'} key={i}>
                            {line || ' '}
                          </span>
                        ))}
                      </code>
                    </pre>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="test" aria-labelledby="test-title">
          <div className="wrap">
            <div className="lab-title">
              <h2 id="test-title">Test before you put the headset on</h2>
              <Link href="/docs/getting-started/testing-on-pico">Read the testing guide</Link>
            </div>
            <ol className="steps">
              {steps.map((s) => (
                <li key={s.title}>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                  <pre className="snippet source">
                    <code>
                      {s.cmd.map((c) => (
                        <span className="ln" key={c}>
                          <span className="p">$ </span>
                          {c.split(' ').map((word, i) => (
                            <Fragment key={`${word}-${i}`}>
                              {i > 0 ? ' ' : null}
                              <span className="w">{word}</span>
                            </Fragment>
                          ))}
                        </span>
                      ))}
                    </code>
                  </pre>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="proof" aria-labelledby="status-title">
          <div className="wrap">
            <div className="lab-title">
              <h2 id="status-title">What is verified, and how</h2>
              <Link href={dashboardUrl}>Read the evidence for each item</Link>
            </div>
            <p className="lab-lede">
              The {total} acceptance items, in order. Green means the code exists and its tests
              pass. An item that needs a headset or the emulator stays yellow until a run is
              recorded for it.
            </p>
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
                  <i className="sw g" aria-hidden="true" />
                  <b>{green}</b> green <small>implemented and verified</small>
                </li>
                <li>
                  <i className="sw y" aria-hidden="true" />
                  <b>{yellow}</b> yellow <small>awaiting external validation</small>
                </li>
                <li>
                  <i className="sw r" aria-hidden="true" />
                  <b>{red}</b> red <small>incomplete or failing</small>
                </li>
              </ul>
            </figure>

            <div className="lower">
              <ul className="paths">
                {paths.map((c) => (
                  <li key={c.href}>
                    <Link href={c.href}>
                      <b>{c.title}</b>
                      <span>{c.text}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <table>
                <caption>What each kind of check proves</caption>
                <tbody>
                  <tr>
                    <th scope="row">CI</th>
                    <td>
                      The example app builds for the mobile, quest and pico flavors, and the unit,
                      script, contract and pack tests pass. No device is involved.
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Headset</th>
                    <td>
                      A PICO 4 Ultra on PICO OS 5 ran the example app: install and launch, its
                      immersive scenes through Viro on OpenXR, and PICO’s own controller models,
                      tested while worn.
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Emulator</th>
                    <td>
                      The PICO OS 6 emulator runs on Apple Silicon macOS and on Windows, not Linux,
                      so no CI job starts it. Its results never stand in for a headset.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="pins">
              Expo SDK {v.expoSdk} / React Native {v.reactNative} / Nitro Modules {v.nitro} /
              react-viro {viro} / PICO Spatial SDK {v.spatialSdk} / PICO CLI {v.picoCli}
            </p>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap">
          <span className="ep-mark">
            <b>
              expo<span>pico</span>
            </b>
          </span>
          <a href={repoUrl}>
            github.com/{gitConfig.user}/{gitConfig.repo}
          </a>
        </div>
      </footer>
    </div>
  );
}
