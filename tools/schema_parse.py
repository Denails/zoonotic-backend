"""Parse the v4 MySQL schema (CREATE TABLE ... ENGINE=InnoDB blocks) into
Python structures. Used by mkmigrations.py and mkmodels.py."""
import re

def strip_comment(line):
    """Split a line into (code, comment), ignoring -- inside quotes."""
    q = False
    for i in range(len(line) - 1):
        ch = line[i]
        if ch == "'":
            q = not q
        elif not q and line[i:i + 2] == '--':
            return line[:i].rstrip(), line[i + 2:].strip()
    return line.rstrip(), ''


def split_top(s, sep=','):
    out, depth, q, cur = [], 0, False, ''
    for ch in s:
        if ch == "'":
            q = not q
        if not q:
            if ch == '(':
                depth += 1
            elif ch == ')':
                depth -= 1
            elif ch == sep and depth == 0:
                out.append(cur)
                cur = ''
                continue
        cur += ch
    if cur.strip():
        out.append(cur)
    return out


def parse(path):
    lines = open(path, encoding='utf8').read().split('\n')
    tables = []
    i = 0
    pending_doc = []
    while i < len(lines):
        ln = lines[i]
        m = re.match(r'^CREATE TABLE (\w+) \($', ln)
        if ln.startswith('-- ') or ln == '--':
            if not ln.startswith('-- ==='):
                pending_doc.append(ln[3:].rstrip())
            i += 1
            continue
        if not m:
            if ln.strip() == '':
                pending_doc = pending_doc  # keep doc across a blank? no
                pending_doc = []
            i += 1
            continue
        name = m.group(1)
        doc = pending_doc
        pending_doc = []
        i += 1
        items = []  # (code, [comments])
        buf, cbuf = '', []
        while not lines[i].startswith(') ENGINE'):
            code, com = strip_comment(lines[i])
            if code.strip() == '' and com:
                # stand-alone comment line inside the table: attach to next item
                cbuf.append(com)
                i += 1
                continue
            buf += (' ' if buf else '') + code.strip()
            if com:
                cbuf.append(com)
            depth = buf.count('(') - buf.count(')')
            if depth == 0 and (buf.endswith(',') or lines[i + 1].startswith(') ENGINE')):
                items.append((buf.rstrip(','), cbuf))
                buf, cbuf = '', []
            i += 1
        i += 1
        tables.append(parse_table(name, doc, items))
    return tables


def parse_enum_values(s):
    vals = []
    for part in split_top(s):
        part = part.strip()
        assert part.startswith("'") and part.endswith("'"), part
        vals.append(part[1:-1].replace("''", "'"))
    return vals


def cols_list(s):
    return [c.strip() for c in s.split(',')]


def parse_table(name, doc, items):
    t = {'name': name, 'doc': doc, 'columns': [], 'primary': None, 'uniques': [],
         'indexes': [], 'fks': [], 'checks': []}
    for code, coms in items:
        com = ' '.join(coms)
        m = re.match(r'CONSTRAINT (\w+)\s+FOREIGN KEY\s*\((\w+)\)\s+REFERENCES\s+(\w+)\s*\((\w+)\)(.*)$', code)
        if m:
            rest = m.group(5).strip()
            od = None
            mm = re.search(r'ON DELETE (SET NULL|CASCADE|RESTRICT|NO ACTION)', rest)
            if mm:
                od = mm.group(1)
            assert 'ON UPDATE' not in rest, code
            t['fks'].append({'name': m.group(1), 'col': m.group(2), 'ref_table': m.group(3),
                             'ref_col': m.group(4), 'on_delete': od, 'comment': com})
            continue
        m = re.match(r'CONSTRAINT (\w+)\s+CHECK\s*\((.*)\)$', code)
        if m:
            t['checks'].append({'name': m.group(1), 'expr': m.group(2), 'comment': com})
            continue
        m = re.match(r'PRIMARY KEY \((.*)\)$', code)
        if m:
            t['primary'] = cols_list(m.group(1))
            continue
        m = re.match(r'UNIQUE KEY (\w+)\s*\((.*)\)$', code)
        if m:
            t['uniques'].append({'name': m.group(1), 'cols': cols_list(m.group(2)), 'comment': com})
            continue
        m = re.match(r'INDEX (\w+)\s*\((.*)\)$', code)
        if m:
            t['indexes'].append({'name': m.group(1), 'cols': cols_list(m.group(2)), 'comment': com})
            continue
        # column
        m = re.match(r'(\w+)\s+(.*)$', code)
        assert m, code
        cname, rest = m.group(1), m.group(2)
        col = {'name': cname, 'comment': com}
        m2 = re.match(r"(ENUM|SET)\((.*?)\)\s*(.*)$", rest)
        if m2 and m2.group(1) in ('ENUM', 'SET'):
            # find matching paren
            depth, q, j = 0, False, rest.index('(')
            for k in range(j, len(rest)):
                ch = rest[k]
                if ch == "'":
                    q = not q
                if q:
                    continue
                if ch == '(':
                    depth += 1
                elif ch == ')':
                    depth -= 1
                    if depth == 0:
                        break
            col['type'] = rest[:j].lower()
            col['values'] = parse_enum_values(rest[j + 1:k])
            rest = rest[k + 1:].strip()
        else:
            m3 = re.match(r'(BIGINT UNSIGNED|INT UNSIGNED|SMALLINT UNSIGNED|TINYINT UNSIGNED|VARCHAR|CHAR|DECIMAL|'
                          r'MEDIUMTEXT|TEXT|BOOLEAN|DATETIME|DATE|TIMESTAMP|TIME|JSON)(\(([\d, ]+)\))?\s*(.*)$', rest)
            assert m3, (name, code)
            col['type'] = m3.group(1).lower()
            col['size'] = [int(x) for x in m3.group(3).split(',')] if m3.group(3) else None
            rest = m3.group(4).strip()
        mg = re.match(r'AS \((.*)\) STORED\s*(.*)$', rest)
        if mg:
            col['stored_as'] = mg.group(1)
            rest = mg.group(2)
        col['auto_increment'] = 'AUTO_INCREMENT' in rest
        col['primary'] = 'PRIMARY KEY' in rest
        col['unique'] = bool(re.search(r'\bUNIQUE\b', rest))
        col['nullable'] = not ('NOT NULL' in rest) and not col['primary']
        md = re.search(r"DEFAULT ('(?:[^']|'')*'|[\w.]+)", rest)
        col['default'] = md.group(1) if md else None
        leftover = re.sub(r"DEFAULT ('(?:[^']|'')*'|[\w.]+)|NOT NULL|NULL|AUTO_INCREMENT|PRIMARY KEY|UNIQUE", '', rest).strip()
        assert leftover == '', (name, cname, leftover)
        t['columns'].append(col)
    if t['primary'] is None:
        pk = [c['name'] for c in t['columns'] if c['primary']]
        t['primary'] = pk or None
    return t


if __name__ == '__main__':
    import sys, json
    ts = parse(sys.argv[1])
    print(len(ts), 'tables')
    for t in ts:
        print(t['name'], len(t['columns']), 'cols', 'pk', t['primary'], 'fks', len(t['fks']),
              'chk', len(t['checks']), 'uq', len(t['uniques']), 'idx', len(t['indexes']))
