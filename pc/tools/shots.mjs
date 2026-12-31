// Renders 1920×1080 pictures as a learner's screen might look, with the command
// lines that stand on them. For measuring the reading and for the tests; the
// pages are our own, with no one's logos or artwork.

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadPlaywright } from './playwright.mjs';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const span = (color, text) => `<span style="color:${color}">${esc(text)}</span>`;

const taskbar = '<div style="position:fixed;left:0;right:0;bottom:0;height:48px;background:#202124;color:#ddd;font:13px sans-serif;display:flex;align-items:center;justify-content:space-between;padding:0 24px"><span>Start &nbsp; Suchen &nbsp; Explorer &nbsp; Edge</span><span>14:32<br>31.12.2026</span></div>';

// line: [prompt html, command, output lines]
function terminal({ prompt, steps, font, size, bg = '#101014', fg = '#d8d8d8', title = 'Terminal', box = '' }) {
  const body = steps.map(([cmd, out = []]) => `${prompt}${esc(cmd)}\n${out.map((l) => esc(l)).join('\n')}${out.length ? '\n' : ''}`).join('');
  return `<body style="margin:0;background:#2b3a4a;width:1920px;height:1080px;overflow:hidden">
<div style="${box || 'position:absolute;left:60px;top:40px;width:1500px;height:940px'};background:${bg};color:${fg};display:flex;flex-direction:column">
<div style="background:#33343b;color:#eee;font:14px sans-serif;padding:8px 14px">${title}</div>
<pre style="margin:0;padding:10px 14px;font:${size}px/1.35 '${font}',monospace;white-space:pre-wrap">${body}</pre></div>${taskbar}</body>`;
}

const kali = `${span('#2d7ff9', '┌──(')}${span('#2d7ff9', 'kali㉿kali')}${span('#2d7ff9', ')-[')}${span('#fff', '~')}${span('#2d7ff9', ']')}\n${span('#2d7ff9', '└─$')} `;
const attackbox = `${span('#8ae234', 'root@ip-10-10-84-21')}:${span('#729fcf', '~')}# `;
const windows = 'PS C:\\Users\\Lea&gt; ';

const NMAP = [
  'Starting Nmap 7.94 ( https://nmap.org ) at 2026-12-31 14:30 CET',
  'Nmap scan report for 10.10.193.44', 'Host is up (0.042s latency).',
  'PORT   STATE SERVICE VERSION', '22/tcp open  ssh     OpenSSH 8.2p1 Ubuntu',
  '80/tcp open  http    Apache httpd 2.4.41', '',
];

function browser({ url, heading, body, width = 1920, left = 0 }) {
  return `<div style="position:absolute;left:${left}px;top:0;width:${width}px;height:1032px;background:#151c2b;color:#e6e9f0;font:17px/1.6 Inter,'DejaVu Sans',sans-serif">
<div style="background:#dee1e6;color:#222;height:40px;display:flex;align-items:end;padding:0 10px;font-size:13px"><span style="background:#fff;padding:8px 18px;border-radius:8px 8px 0 0">Lernraum</span></div>
<div style="background:#fff;color:#202124;height:44px;display:flex;align-items:center;gap:14px;padding:0 14px;font:15px 'DejaVu Sans',sans-serif"><span>← → ⟳</span><span style="background:#f1f3f4;border-radius:18px;padding:5px 18px;flex:1">${esc(url)}</span></div>
<div style="padding:26px 40px"><h1 style="font-size:30px;margin:0 0 12px">${esc(heading)}</h1>${body}</div></div>`;
}
const page = (inner) => `<body style="margin:0;background:#151c2b;width:1920px;height:1080px;overflow:hidden">${inner}${taskbar}</body>`;

const user = (who) => `${span('#8ae234', who)}:${span('#729fcf', '~')}$ `;
// A plain user's prompt ends in "$", which reading tends to mistake.
const dollar = (name, who, font, size) => {
  const steps = [['whoami', [who.split('@')[0]]], ['pwd', ['/home/x']], ['ls -la', ['drwxr-xr-x  2 x x 4096 Dokumente', '-rw-r--r--  1 x x   38 notiz.txt']],
    ['cat notiz.txt', ['Viel Erfolg beim Lernen!']], ['grep "Erfolg" notiz.txt', ['Viel Erfolg beim Lernen!']], ['cd Dokumente'], ['ls'], ['cd ..'], ['cat notiz.txt']];
  return { name, html: terminal({ prompt: user(who), font, size, steps, title: `${who}: ~` }), commands: steps.map(([cmd]) => cmd) };
};

export const SCENES = [
  dollar('dollar-dejavu-14', 'user@uebung', 'DejaVu Sans Mono', 14),
  dollar('dollar-jetbrains-16', 'tryhackme@linux1', 'JetBrains Mono', 16),
  dollar('dollar-liberation-15', 'karen@wade7363', 'Liberation Mono', 15),
  {
    name: 'kali-dejavu-15',
    html: terminal({
      prompt: kali, font: 'DejaVu Sans Mono', size: 15, title: 'kali@kali: ~',
      steps: [
        ['nmap -sV -sC -p- 10.10.193.44', NMAP],
        ['gobuster dir -u http://10.10.193.44 -w /usr/share/wordlists/dirb/common.txt', ['/admin   (Status: 301)', '/uploads (Status: 301)']],
        ['cat /etc/passwd', ['root:x:0:0:root:/root:/bin/bash']],
        ['chmod +x linpeas.sh'],
        ['ssh user@10.10.193.44'],
      ],
    }),
    commands: ['nmap -sV -sC -p- 10.10.193.44', 'gobuster dir -u http://10.10.193.44 -w /usr/share/wordlists/dirb/common.txt', 'cat /etc/passwd', 'chmod +x linpeas.sh', 'ssh user@10.10.193.44'],
  },
  {
    name: 'attackbox-jetbrains-14',
    html: terminal({
      prompt: attackbox, font: 'JetBrains Mono', size: 14, bg: '#300a24', title: 'root@ip-10-10-84-21: ~',
      steps: [
        ['ls -la', ['drwxr-xr-x  2 root root 4096 Dec 31 14:01 .', '-rw-r--r--  1 root root   38 Dec 31 14:01 flag.txt']],
        ['cd /var/www/html'], ['sudo -l'],
        ['find / -perm -4000 -type f 2>/dev/null', ['/usr/bin/passwd', '/usr/bin/sudo']],
        ['grep -r "password" /etc'],
        ['hydra -l admin -P /usr/share/wordlists/rockyou.txt ssh://10.10.193.44'],
        ['nc -lvnp 4444', ['listening on [any] 4444 ...']],
        ['python3 -m http.server 8000'],
      ],
    }),
    commands: ['ls -la', 'cd /var/www/html', 'sudo -l', 'find / -perm -4000 -type f 2>/dev/null', 'grep -r "password" /etc', 'hydra -l admin -P /usr/share/wordlists/rockyou.txt ssh://10.10.193.44', 'nc -lvnp 4444', 'python3 -m http.server 8000'],
  },
  {
    name: 'powershell-liberation-16',
    html: terminal({
      prompt: windows, font: 'Liberation Mono', size: 16, bg: '#012456', fg: '#eeedf0', title: 'Windows PowerShell',
      steps: [
        ['ipconfig /all', ['Windows IP Configuration', '   Host Name . . . . . . . . . . . . : DESKTOP-4F2K']],
        ['netstat -ano', ['  TCP    0.0.0.0:135   0.0.0.0:0   LISTENING   968']],
        ['ping 10.10.193.44'], ['whoami /priv'], ['Get-ChildItem -Recurse'],
      ],
    }),
    commands: ['ipconfig /all', 'netstat -ano', 'ping 10.10.193.44', 'whoami /priv', 'Get-ChildItem -Recurse'],
  },
  {
    name: 'light-terminal-dejavu-13',
    html: terminal({
      prompt: 'user@thm:~$ ', font: 'DejaVu Sans Mono', size: 13, bg: '#ffffff', fg: '#111111', title: 'Terminal',
      steps: [
        ['curl -I http://10.10.193.44', ['HTTP/1.1 200 OK', 'Server: Apache/2.4.41']],
        ['wget http://10.10.193.44/notes.txt'], ['tar -xvzf backup.tar.gz'], ['ps aux'],
        ['ss -tulpn'], ['john --wordlist=rockyou.txt hash.txt'],
      ],
    }),
    commands: ['curl -I http://10.10.193.44', 'wget http://10.10.193.44/notes.txt', 'tar -xvzf backup.tar.gz', 'ps aux', 'ss -tulpn', 'john --wordlist=rockyou.txt hash.txt'],
  },
  {
    name: 'browser-room',
    room: 'linuxfundamentalspart1',
    html: page(browser({
      url: 'tryhackme.com/room/linuxfundamentalspart1', heading: 'Linux Fundamentals Part 1',
      body: `<p>Task 4: Interacting With the Filesystem</p><p>In this task you will learn how to move around the filesystem. Use the command <b>ls</b> to list files, <b>cd</b> to change directory and <b>cat</b> to show the contents of a file. The command <b>pwd</b> prints your working directory.</p><p>Answer the questions below: how many folders are there?</p>`,
    })),
    commands: [],
    names: ['ls', 'cd', 'cat', 'pwd'],
  },
  {
    name: 'split-browser-terminal',
    room: 'nmap01',
    html: `<body style="margin:0;background:#151c2b;width:1920px;height:1080px;overflow:hidden">${browser({
      url: 'https://tryhackme.com/room/nmap01', heading: 'Nmap Live Host Discovery', width: 900,
      body: '<p>When we want to find hosts that are online, we can use a ping scan. Read the task and try it in the terminal on the right.</p>',
    })}${terminal({
      prompt: attackbox, font: 'DejaVu Sans Mono', size: 15, box: 'position:absolute;left:910px;top:0;width:1010px;height:1032px', title: 'AttackBox',
      steps: [['nmap -sn 10.10.193.0/24', ['Nmap done: 256 IP addresses (3 hosts up)']], ['nmap -PS -p 80,443 10.10.193.44'], ['arp-scan -l'], ['traceroute 10.10.193.44']],
    }).replace(/^<body[^>]*>|<\/body>$/g, '')}</body>`,
    commands: ['nmap -sn 10.10.193.0/24', 'nmap -PS -p 80,443 10.10.193.44', 'arp-scan -l', 'traceroute 10.10.193.44'],
  },
  {
    name: 'kali-small-13',
    html: terminal({
      prompt: kali, font: 'JetBrains Mono', size: 13, title: 'kali@kali: ~/Downloads',
      steps: [
        ['enum4linux -a 10.10.10.5', ['Starting enum4linux v0.9.1']],
        ['smbclient -L //10.10.10.5/ -N'], ['chmod 600 id_rsa'], ['ssh -i id_rsa john@10.10.10.5'],
        ['nikto -h http://10.10.10.5'], ['unzip files.zip'], ["echo 'aGVsbG8=' | base64 -d", ['hello']],
        ['nmap -sU -T4 -oN scan.txt 10.10.10.5'],
      ],
    }),
    commands: ['enum4linux -a 10.10.10.5', 'smbclient -L //10.10.10.5/ -N', 'chmod 600 id_rsa', 'ssh -i id_rsa john@10.10.10.5', 'nikto -h http://10.10.10.5', 'unzip files.zip', "echo 'aGVsbG8=' | base64 -d", 'nmap -sU -T4 -oN scan.txt 10.10.10.5'],
  },
];

/** A screen with nothing for a logbook. */
export const NOTHING = {
  name: 'nothing',
  html: page('<div style="margin:200px auto;width:700px;color:#fff;font:28px sans-serif"><p>Urlaubsfotos</p><p>Sommer am Meer, drei Bilder ausgewählt.</p></div>'),
};

/** A task's text alone: no command, no address. Its heading stands large. */
export const TASK = {
  name: 'task-page',
  heading: 'Offensive Security Intro',
  html: page(browser({
    url: 'Lernraum', heading: 'Offensive Security Intro',
    body: '<p>Task 1: What is Offensive Security?</p><p>To outsmart an attacker you need to think like one. This is what offensive security is about: breaking into computer systems, exploiting bugs and finding loopholes in applications, to gain access that nobody should have.</p><p>Answer the questions below: which of the two teams looks for weak points?</p>',
  })),
};

// Made-up names in the way a room's page and a path's overview are laid out.
const crumbs = (name, path, module, room, slug, task) => ({
  name,
  html: page(browser({
    url: `tryhackme.com/room/${slug}`, heading: room,
    body: `<p style="font-size:15px;color:#9aa3b5;margin:0 0 6px">${esc(path)} &gt; ${esc(module)} &gt; ${esc(room)}</p><p>Room progress: 33% &nbsp;&nbsp; Save Room &nbsp;&nbsp; Recommend</p><p>Task 1: ${esc(task)}</p><p>Read the text of this task with care, then answer the questions below.</p>`,
  })),
});
export const ROOM_PAGE = crumbs('room-crumbs', 'Cyber Security 101', 'Start Your Cyber Security Journey', 'Search Skills', 'searchskills', 'Evaluation of Search Results');
export const NEXT_ROOM = crumbs('next-crumbs', 'Cyber Security 101', 'Linux Fundamentals', 'Linux Shells', 'linuxshells', 'What a shell is');

const at = (x, y, text, style = '') => `<div style="position:absolute;left:${x}px;top:${y}px;white-space:nowrap;${style}">${text}</div>`;
export const PATH_MAP = {
  name: 'path-map',
  html: page(`${browser({ url: 'tryhackme.com/paths', heading: '', body: '' })}${[
    at(560, 130, 'Cyber Security 101', 'font:700 34px Inter,sans-serif'),
    at(80, 230, 'Complete the path for a certificate of completion'),
    at(80, 290, 'Resume learning'),
    at(80, 900, 'Cyber Security 101'), at(330, 900, 'Module 1/14'),
    at(880, 250, 'Module 1', 'font-size:14px'), at(880, 278, 'Start Your Cyber Security Journey', 'font:700 22px Inter,sans-serif'),
    at(1300, 360, 'Offensive Security<br>Intro'),
    at(640, 450, 'Defensive Security<br>Intro', 'text-align:right'),
    at(1300, 540, 'Search Skills'),
    at(1040, 700, 'Module 2', 'font-size:14px'), at(1000, 728, 'Linux Fundamentals', 'font:700 22px Inter,sans-serif'),
    at(1300, 810, 'Linux Shells'),
  ].join('')}`).replace('<body style="', '<body style="color:#e6e9f0;font:18px Inter,\'DejaVu Sans\',sans-serif;'),
};

export async function render(dir, scenes = SCENES) {
  mkdirSync(dir, { recursive: true });
  const { chromium } = loadPlaywright();
  const browserUnderTest = await chromium.launch();
  const tab = await browserUnderTest.newPage({ viewport: { width: 1920, height: 1080 } });
  const files = {};
  for (const scene of scenes) {
    await tab.setContent(`<!doctype html><meta charset="utf-8">${scene.html}`);
    await tab.evaluate(() => document.fonts.ready);
    files[scene.name] = join(dir, `${scene.name}.png`);
    writeFileSync(files[scene.name], await tab.screenshot());
  }
  await browserUnderTest.close();
  return files;
}
