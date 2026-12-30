import { createLowlight } from 'lowlight'
import bash from 'highlight.js/lib/languages/bash'
import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import css from 'highlight.js/lib/languages/css'
import diff from 'highlight.js/lib/languages/diff'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import plaintext from 'highlight.js/lib/languages/plaintext'
import python from 'highlight.js/lib/languages/python'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'

/** The editor and the published page colour code with the same grammars. */
export const lowlight = createLowlight({ bash, c, cpp, css, diff, java, javascript, json, plaintext, python, sql, typescript, xml, yaml })

export const LANGS: [string, string][] = [
  ['bash', 'terminal'], ['python', 'python'], ['c', 'c'], ['cpp', 'c++'], ['java', 'java'], ['javascript', 'javascript'], ['typescript', 'typescript'],
  ['json', 'json'], ['yaml', 'yaml'], ['sql', 'sql'], ['xml', 'html'], ['css', 'css'], ['diff', 'diff'], ['plaintext', 'plain'],
]
export const langName = (id: string) => LANGS.find(([l]) => l === id)?.[1] ?? 'plain'
