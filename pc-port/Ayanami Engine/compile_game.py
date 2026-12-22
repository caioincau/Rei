#!/usr/bin/env python3
"""Compile all 164 unmodified scenario scripts from exec.idx/exec.lb5 into game.json,
matching rei02.exe's exact tokenization, indentation block resolver, and .var declarations."""

import json
import re
import struct
import sys
from pathlib import Path

# Known script opcodes matching rei02.exe (lowercased)
KNOWN_OPS = {
    '=', 'nop', 'else', 'flash', 'flash2', 'load', 'load.merge', 'call', 'return',
    'wait', 'waitex', 'userwait', 'end', 'stop', 'jump', 'goto', 'if', 'loop', 'dump',
    'print', 'select', 'select.locate', 'select.goto', 'on.goto', 'on.call',
    'snow.open', 'snow.close', 'fireball.open', 'fireball.close',
    'nebula.open', 'nebula.close', 'matsuri.open', 'matsuri.close',
    'bg.open', 'bg.close', 'bg.load', 'bg.overlap', 'bg.overlap2', 'bgfunction', 'bg.function',
    'event.open', 'event.close', 'event.load', 'event.locate', 'event.offset', 'event.scroll',
    'event.fadein', 'event.fadeout', 'event.whitein', 'event.whiteout', 'event.overlap',
    'event2.open', 'event2.close', 'event2.load', 'event2.locate', 'event2.offset', 'event2.scroll',
    'event2.fadein', 'event2.fadeout', 'event2.whitein', 'event2.whiteout', 'event2.overlap',
    'event1e.open', 'event1e.close', 'event1e.load', 'event1e.locate', 'event1e.offset', 'event1e.scroll', 'event1e.logic01',
    'event3.open', 'event3.close', 'event3.load', 'event3.locate',
    'event3.loadfadecolor', 'event3.loadfadecolor2', 'event3.loadatfield', 'event3.loadoverlap',
    'event3.animelimitcount', 'event3.shindo', 'event3.shindo.repart',
    'face.open', 'face.close', 'face.close.all', 'face.load', 'face.load.jotai', 'face.open.jotai',
    'face.overlap.load', 'face.color.load', 'face.locate', 'face.locate.default', 'face.style',
    'text.open', 'text.close', 'text.close.all', 'text.open.battle', 'text.open.crystal', 'text.open.crystal2',
    'text.locate', 'text.move', 'text.wait', 'text.flash', 'text.flash.on', 'text.flash.off', 'text.hidden.sw',
    'girl.open', 'girl.close', 'girl.load', 'girl.load.current', 'girl.load.number',
    'girl.scroll.width', 'girl.scroll.hight', 'girl.show.hold',
    'girl.set.dress', 'girl.set.jotai', 'girl.set.dress.and.jotai', 'girl.get.dress.and.jotai',
    'girl.check.put.on.icondress', 'girl.set.icondress', 'girl.dressnumber.to.itemnumber',
    'calendar.open', 'calendar.close', 'calendar.demo', 'calendar.update', 'calendar.increment',
    'command.open', 'command.close', 'command.select',
    'title.open', 'title.close', 'title.select',
    'album.open', 'album.close', 'album.recover', 'album.disable', 'album.select', 'album.previewfile', 'album.set',
    'visual.open', 'visual.close', 'visual.load',
    'saveload.open', 'saveload.close', 'saveload.savemode', 'saveload.select',
    'saveload.disksave', 'saveload.diskload', 'saveload.set.loadscriptname', 'saveload.loadscript',
    'status.open', 'status.close', 'status.open.smooth', 'status.close.smooth',
    'status.max', 'status.locate', 'status.locate.under', 'status.default', 'status.set', 'status.sval',
    'status02.junban', 'status02.show', 'status02.show.notextopen',
    'schedule.open', 'schedule.close', 'schedule.clear', 'schedule.select', 'schedule.max',
    'schedule.topday', 'schedule.set', 'schedule.kekka.open', 'schedule.kekka.close',
    'schedule.afterday.check', 'schedule.erase.oneday', 'schedule.mode.change', 'schedule.user.set',
    'shopbotton.open', 'shopbotton.close', 'shopbotton.select', 'shopbotton.set.comic',
    'item.open', 'item.close', 'item.select', 'item.loadboard', 'item.gold.flash',
    'item.clear', 'item.append', 'item.clear2', 'item.append2', 'item.deletecurrent2',
    'item.count.get', 'item.count2.get', 'item.max.check', 'item.table.set', 'item.table.get',
    'item.search1', 'item.selectshow',
    'keyin.open', 'keyin.close', 'keyin.input',
    'keyin.name.open', 'keyin.name.close', 'keyin.name.select',
    'keyin.word.open', 'keyin.word.close', 'keyin.word.select',
    'db01.open', 'db01.close', 'db01.dbpath', 'db01.filerecordanalize', 'db01.recordmax',
    'db01.seek.top', 'db01.seek.last', 'db01.check', 'db01.readonerecord', 'db01.dbsequentialreadreverse',
    'db01.writeonerecord', 'db01.currentarraytovalue',
    'db01.searchread', 'db01.searchreadnext', 'db01.searchread2', 'db01.searchreadnext2',
    'db01.searchread2xor1', 'db01.searchreadnext2xor1',
    'db01.searchreadid', 'db01.searchreadnextid', 'db01.searchreadid02or', 'db01.searchreadnextid02or',
    'db01.searchreadidmaxcheck', 'db01.searchreadidmaxcheck02or', 'db01.converttool01',
    'rand', 'rand.set', 'rand.add', 'rand.sub', 'rand.sub.band', 'rand.sub.band2',
    'rand.check', 'rand.goto', 'rand.call', 'rand.srand',
    'string.comp', 'string.icomp', 'string.copy', 'string.cat',
    'debug.mode.check', 'd3d.open', 'd3d.close',
    'sound.play', 'sound.stop', 'sound.stop.all', 'sound.stop0102',
    'voice', 'voice.stop', 'se', 'se.stop', 'se2', 'se2.stop',
    'music', 'music.replay', 'music.stop', 'music.high', 'music.off',
    'max', 'min', 'on.skip', 'off.skip', 'parainit',
    'staffroll.open', 'staffroll.close', 'staffroll.clear', 'staffroll.append',
    'staffroll.appendhi', 'staffroll.offsetx', 'staffroll.adjast', 'staffroll.viewport', 'staffroll.test01',
    'battle.open', 'battle.close', 'battle.quickclose', 'battle.setview', 'battle.flash',
    'battle.overlapview', 'battle.anime2view.on', 'battle.anime2view.off',
    'battle.angel', 'battle.set7angel', 'battle.setsonsho', 'battle.setkougeki', 'battle.setbougyo',
    'battle.setangelhp', 'battle.meter.open', 'battle.meter.close', 'battle.meter.allclose',
    'battle.view.openangelmaker', 'battle.view.openquickangelmaker',
    'battle.view.closeangelmaker', 'battle.view.closequickangelmaker',
    'battle.view.moveangelmaker', 'battle.view.angelmaker.tag', 'battle.view.angelmaker.radar',
    'battle.view.openevamaker', 'battle.view.openquickevamaker',
    'battle.view.closeevamaker', 'battle.view.closequickevamaker',
    'battle.view.moveevamaker', 'battle.view.evamaker.tag',
    'battle.view.centermoniter.jogedo', 'battle.view.centermoniter.stop', 'battle.view.centermoniter.restart',
}

# Exact Shift-JIS fragments left untranslated in the Russian exec.lb5 (verified against rei02.exe/scripts)
SJIS_FIXES = [
    (b'\x81\x8a', '\u2665'),          # heart1.bmp inline glyph (DRINK♥ in e042)
    (b'\x81\x48', '?'),               # fullwidth ?
    (b'\x81\x49', '!'),               # fullwidth !
    (b'\x81\x63', '...'),             # ellipsis …
    (b'\x81\x7e\x81\x9b\x81\x7e', 'XOX'),  # ×○× in e042
    (b'\x81\x97', '*'),               # ＠/＊
    (b'\x83n\x83\x93\x83J\x83`', 'носовой платок'),  # ハンカチ default Christmas gift in init.txt
    (b'\x82\xcd ', ' стоит '),        # は (price message in e022/e042)
    (b'\x89~\x82\xc9\x82\xc8\x82\xe8\x82\xdc\x82\xb7\x81v ', ' йен. '),  # 円になります」
    (b'\x93\xfa\x8c\xfc\x81u\x96\xda\x95W\x81A\x8a\xae\x91S\x82\xc9\x92\xbe\x96\xd9\x82\xb5\x82\xdc\x82\xb5\x82\xbd\x81v ',
     'Хьюга: Цель полностью обездвижена. '),  # 日向「目標、完全に沈黙しました」 in e046
]


def decode_script_bytes(raw: bytes) -> str:
    """Decode XOR-0xFF script bytes cleanly, preserving heart glyph and fixing Shift-JIS fragments inside quotes."""
    dec = bytes(b ^ 0xFF for b in raw)
    out_lines = []
    for line in dec.splitlines():
        # Strip inline ; comments outside quotes
        buf = bytearray()
        inq = False
        i = 0
        n = len(line)
        while i < n:
            c = line[i]
            if c == 34:  # "
                inq = not inq
                buf.append(c)
                i += 1
            elif c == 59 and not inq:  # ;
                break
            elif not inq and c == 0x81 and i + 1 < n and line[i + 1] == 0x40:
                # Fullwidth space outside quotes -> skip trailing/stray
                i += 2
            else:
                buf.append(c)
                i += 1
        # Now decode line, applying SJIS_FIXES inside quoted strings
        bline = bytes(buf)
        if not bline.strip():
            out_lines.append('')
            continue
        # Process quoted vs unquoted segments
        parts = []
        pos = 0
        while pos < len(bline):
            q = bline.find(b'"', pos)
            if q == -1:
                parts.append(bline[pos:].decode('cp1251', 'replace'))
                break
            if q > pos:
                parts.append(bline[pos:q].decode('cp1251', 'replace'))
            q2 = bline.find(b'"', q + 1)
            if q2 == -1:
                seg = bline[q:]
                pos = len(bline)
            else:
                seg = bline[q:q2 + 1]
                pos = q2 + 1
            # Apply Shift-JIS fixes on seg (preserving quotes)
            inner = seg[1:-1] if seg.endswith(b'"') and len(seg) >= 2 else seg[1:]
            # Replace known byte patterns
            s_out = []
            j = 0
            while j < len(inner):
                matched = False
                for pat, rep in SJIS_FIXES:
                    if inner.startswith(pat, j):
                        s_out.append(rep)
                        j += len(pat)
                        matched = True
                        break
                if not matched:
                    # Single cp1251 byte
                    s_out.append(inner[j:j + 1].decode('cp1251', 'replace'))
                    j += 1
            parts.append('"' + ''.join(s_out) + ('"' if seg.endswith(b'"') and len(seg) >= 2 else ''))
        out_lines.append(''.join(parts))
    return '\n'.join(out_lines)


def parse_local_decl(line: str, locals_dict: dict):
    """Parse .name, .name=val, .arr[N], .arr[N]=v1,v2,..."""
    s = line[1:].strip()
    eq = s.find('=')
    lhs = s[:eq].strip() if eq != -1 else s
    rhs = s[eq + 1:].strip() if eq != -1 else None
    m = re.match(r'^([a-zA-Z_][a-zA-Z0-9_.]*)(?:\[(\d+)\])?$', lhs)
    if not m:
        return
    name = m.group(1).lower()
    arr_len = int(m.group(2)) if m.group(2) is not None else None
    if arr_len is not None:
        if rhs is None:
            locals_dict[name] = [0] * arr_len
        else:
            # Parse comma-separated strings or numbers (handles empty slots like ,"протеин...")
            items = []
            i = 0
            n = len(rhs)
            while i < n:
                while i < n and rhs[i] in ' \t':
                    i += 1
                if i >= n:
                    break
                if rhs[i] == ',':
                    items.append('')
                    i += 1
                elif rhs[i] == '"':
                    j = rhs.find('"', i + 1)
                    if j == -1:
                        items.append(rhs[i + 1:])
                        i = n
                    else:
                        items.append(rhs[i + 1:j])
                        i = j + 1
                        while i < n and rhs[i] in ' \t':
                            i += 1
                        if i < n and rhs[i] == ',':
                            i += 1
                else:
                    j = rhs.find(',', i)
                    tok = (rhs[i:] if j == -1 else rhs[i:j]).strip()
                    try:
                        items.append(int(tok))
                    except ValueError:
                        items.append(tok)
                    i = n if j == -1 else j + 1
            while len(items) < arr_len:
                items.append('' if (items and isinstance(items[0], str)) else 0)
            locals_dict[name] = items[:arr_len]
    else:
        if rhs is None:
            locals_dict[name] = 0
        elif rhs.startswith('"'):
            locals_dict[name] = rhs[1:-1] if rhs.endswith('"') else rhs[1:]
        else:
            try:
                locals_dict[name] = int(rhs)
            except ValueError:
                locals_dict[name] = 0


def calc_indent(raw_line: str) -> int:
    """Count leading spaces/tabs exactly like rei02.exe 0x4468c0."""
    n = 0
    for ch in raw_line:
        if ch in (' ', '\t'):
            n += 1
        else:
            break
    return n


def parse_script(name: str, raw: bytes) -> dict:
    text = decode_script_bytes(raw)
    raw_lines = text.splitlines()

    # Join '&' continuation lines (used by .itemname[100]=...& and similar)
    joined = []
    i = 0
    while i < len(raw_lines):
        line = raw_lines[i]
        s = line.rstrip()
        if s.endswith('&') and s.lstrip().startswith('.'):
            acc = s[:-1]
            i += 1
            while i < len(raw_lines):
                nxt = raw_lines[i].strip()
                i += 1
                if not nxt:
                    continue
                if nxt.endswith('&'):
                    acc += nxt[:-1]
                else:
                    acc += nxt
                    break
            joined.append(acc)
        else:
            joined.append(line)
            i += 1

    # First pass: collect .locals, labels, and code lines with their exact line-index & indent
    locals_dict = {}
    labels = {}
    code_lines = []  # list of (indent, stripped_text, orig_idx)

    # Note: In rei02.exe (0x430490), indent transitions are tracked over ALL non-empty lines
    # (including labels and comments? No, comments/empty are skipped or stripped).
    # Labels have indent 0. Empty lines are skipped by FUN_00446230 > 0.
    transitions = []  # (new_indent, old_indent, code_idx)
    prev_indent = 0

    for orig_idx, raw_line in enumerate(joined):
        s = raw_line.strip()
        if not s:
            continue
        ind = calc_indent(raw_line)
        if s.startswith('.'):
            parse_local_decl(s, locals_dict)
            continue
        if s.startswith('#'):
            lbl = s[1:].strip().split()[0].lower()
            labels[lbl] = len(code_lines)
            if ind != prev_indent:
                transitions.append((ind, prev_indent, len(code_lines)))
                prev_indent = ind
            continue
        if ind != prev_indent:
            transitions.append((ind, prev_indent, len(code_lines)))
            prev_indent = ind
        code_lines.append((ind, s, orig_idx))

    # Build exact 0x430570 (if-skip) and 0x430730 (loop-back) resolvers
    def resolve_if_skip(line_idx: int) -> int:
        cur_indent = 0
        for ti, (new_ind, old_ind, t_line) in enumerate(transitions):
            if t_line > line_idx:
                for j in range(ti, len(transitions)):
                    if transitions[j][0] <= cur_indent:
                        return transitions[j][2]
                return len(code_lines)
            cur_indent = new_ind
        return len(code_lines)

    def resolve_loop_back(line_idx: int) -> int:
        cur_indent = 0
        for ti in range(len(transitions) - 1, -1, -1):
            new_ind, old_ind, t_line = transitions[ti]
            if t_line < line_idx:
                for j in range(ti, -1, -1):
                    if transitions[j][1] <= cur_indent:
                        return transitions[j][2]
                return 0
            cur_indent = new_ind
        return 0

    # Second pass: compile each code line to [op, arg_str, target?]
    code = []
    unknown_ops = []
    for idx, (ind, s, orig_idx) in enumerate(code_lines):
        # Check assignment: var = expr or var[i] = expr
        if re.match(r'^[a-zA-Z_][a-zA-Z0-9_.]*(?:\[[^\]]+\])?\s*=(?!=)', s):
            code.append(['=', s])
            continue

        # Tokenize op (handling quote auto-split like print"...", select"...", select.goto"...")
        m = re.match(r'^([^\s,"]+)(.*)$', s)
        if not m:
            code.append(['nop', s])
            continue
        op_raw = m.group(1)
        rest = m.group(2).strip()
        if rest.startswith(','):
            rest = rest[1:].strip()
        op = op_raw.lower()

        if op == 'if':
            # Check for inline assignment/statement after condition?
            # In rei02.exe: if (cond) \n \t body — check if any inline body exists
            tgt = resolve_if_skip(idx)
            code.append(['if', rest, tgt])
        elif op == 'loop':
            tgt = resolve_loop_back(idx)
            code.append(['loop', rest, tgt])
        elif op in KNOWN_OPS:
            code.append([op, rest])
        elif op in labels:
            # Implicit subroutine call to local label (status1, talk1, system1, dbrundomsearch, etc.)
            code.append(['call', op])
        else:
            # Known silent no-op typos in original scripts (verified in rei02.exe)
            if op in ('face.lcoate', 'rint', 'event2.', 'face.close.3', ':', 'p') or 'shop01.txt' in op:
                if op == 'face.close.3':
                    code.append(['face.close', '3'])
                else:
                    code.append(['nop', s])
            else:
                unknown_ops.append((name, orig_idx + 1, op, s))
                # Could be an implicit label call to a merged script label (e.g. e100)
                code.append(['call_or_nop', op])

    return {
        'locals': locals_dict,
        'labels': labels,
        'code': code,
        '_unknown': unknown_ops,
    }


def main():
    arik_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(
        '/Users/h009/.gemini/antigravity/brain/db808213-a319-4a04-86ae-11cd23137199/scratch/arik'
    )
    out_path = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parent / 'game.json'

    idx_bytes = (arik_dir / 'exec.idx').read_bytes()
    lb5_bytes = (arik_dir / 'exec.lb5').read_bytes()
    count = struct.unpack_from('<I', idx_bytes, 0)[0]

    game = {}
    all_unknown = []
    for i in range(count):
        off, sz, flag, fname_b = struct.unpack_from('<IIB15s', idx_bytes, 4 + i * 24)
        fname = fname_b.split(b'\x00')[0].decode('ascii', 'replace')
        stem = Path(fname).stem.lower()
        if stem == 'db01':
            continue  # db01.txt is the empty word database, not a script
        parsed = parse_script(stem, lb5_bytes[off:off + sz])
        all_unknown.extend(parsed.pop('_unknown'))
        game[stem] = parsed

    out_path.write_text(json.dumps(game, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'Compiled {len(game)} scripts -> {out_path} ({out_path.stat().st_size:,} bytes)')
    if all_unknown:
        print(f'Unknown ops ({len(all_unknown)}):')
        for u in all_unknown:
            print(' ', u)
    else:
        print('Zero unknown ops!')


if __name__ == '__main__':
    main()
