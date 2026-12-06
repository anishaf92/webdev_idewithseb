import crypto from 'node:crypto';

export interface SebConfigOptions {
  startURL: string;
  allowedDomains?: string[];
  enableURLFilter?: boolean;
  allowDeveloperTools?: boolean;
  allowQuit?: boolean;
  quitPassword?: string;
  kioskMode?: boolean;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sha256HexUpper(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex').toUpperCase();
}

/**
 * Generates an unencrypted Safe Exam Browser (.seb) XML plist configuration file.
 * Can be opened directly in SEB or imported into the SEB Config Tool to sign/encrypt.
 */
export function generateSebConfigXml(options: SebConfigOptions): string {
  const startURL = options.startURL.trim();
  const enableURLFilter = options.enableURLFilter ?? true;
  const allowDeveloperTools = options.allowDeveloperTools ?? false;
  const allowQuit = options.allowQuit ?? true;
  const kioskMode = options.kioskMode ?? true;
  const quitHash = options.quitPassword ? sha256HexUpper(options.quitPassword) : '';

  let baseOriginRule = startURL;
  try {
    const parsed = new URL(startURL);
    baseOriginRule = `${parsed.origin}/*`;
  } catch {
    // Keep provided startURL if not fully qualified
  }

  const filterRules: Array<{ expression: string }> = [{ expression: baseOriginRule }];
  for (const domain of options.allowedDomains || []) {
    const clean = domain.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    if (!clean) continue;
    filterRules.push({ expression: `https://${clean}/*` });
    filterRules.push({ expression: `http://${clean}/*` });
  }

  const urlFilterXml = filterRules
    .map(
      (rule) => `      <dict>
        <key>action</key>
        <integer>1</integer>
        <key>active</key>
        <true/>
        <key>expression</key>
        <string>${escapeXml(rule.expression)}</string>
        <key>regex</key>
        <false/>
      </dict>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>originatorVersion</key>
  <string>SEB_Win_3.7.0</string>
  <key>startURL</key>
  <string>${escapeXml(startURL)}</string>
  <key>sebServerFallback</key>
  <false/>
  <key>browserViewMode</key>
  <integer>${kioskMode ? 1 : 0}</integer>
  <key>mainBrowserWindowWidth</key>
  <string>100%</string>
  <key>mainBrowserWindowHeight</key>
  <string>100%</string>
  <key>enableBrowserWindowToolbar</key>
  <false/>
  <key>hideBrowserWindowToolbar</key>
  <true/>
  <key>showTaskBar</key>
  <${allowQuit ? 'true' : 'false'}/>
  <key>taskBarHeight</key>
  <integer>40</integer>
  <key>showReloadButton</key>
  <true/>
  <key>showReloadWarning</key>
  <false/>
  <key>browserWindowAllowReload</key>
  <true/>
  <key>browserWindowAllowAddressBar</key>
  <false/>
  <key>allowDeveloperTools</key>
  <${allowDeveloperTools ? 'true' : 'false'}/>
  <key>enableRightMouse</key>
  <true/>
  <key>newBrowserWindowByLinkPolicy</key>
  <integer>0</integer>
  <key>newBrowserWindowByScriptPolicy</key>
  <integer>0</integer>
  <key>allowQuit</key>
  <${allowQuit ? 'true' : 'false'}/>
  <key>ignoreExitKeys</key>
  <${allowQuit ? 'false' : 'true'}/>
  <key>hashedQuitPassword</key>
  <string>${escapeXml(quitHash)}</string>
  <key>allowSwitchToApplications</key>
  <${kioskMode ? 'false' : 'true'}/>
  <key>enableURLFilter</key>
  <${enableURLFilter ? 'true' : 'false'}/>
  <key>enableURLContentFilter</key>
  <false/>
  <key>URLFilterEnable</key>
  <${enableURLFilter ? 'true' : 'false'}/>
  <key>URLFilterRules</key>
  <array>
${urlFilterXml}
  </array>
  <key>sendBrowserExamKey</key>
  <true/>
</dict>
</plist>
`;
}
