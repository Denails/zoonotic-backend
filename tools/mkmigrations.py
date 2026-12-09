"""Generate Laravel migrations from schema v4 (one file per table, then one
for foreign keys, one for views). Usage: python mkmigrations.py schema.sql web/"""
import os, re, sys, glob
from schema_parse import parse

SQL, WEB = sys.argv[1], sys.argv[2]
MIG = os.path.join(WEB, 'database', 'migrations')
PREFIX = '2026_12_07_'


def php_str(s):
    return "'" + s.replace('\\', '\\\\').replace("'", "\\'") + "'"


def php_default(d):
    if d.startswith("'"):
        return php_str(d[1:-1].replace("''", "'"))
    if d.upper() == 'TRUE':
        return 'true'
    if d.upper() == 'FALSE':
        return 'false'
    if re.match(r'^-?\d+$', d):
        return d
    if re.match(r'^-?\d+\.\d+$', d):
        return php_str(d)  # keep exact decimal text
    raise ValueError(d)


def column_line(c):
    n, t, sz = c['name'], c['type'], c.get('size')
    if t == 'bigint unsigned' and c['auto_increment']:
        s = "$table->id()" if n == 'id' else f"$table->id({php_str(n)})"
        return s + ';'
    m = {
        'bigint unsigned': 'unsignedBigInteger', 'int unsigned': 'unsignedInteger',
        'smallint unsigned': 'unsignedSmallInteger', 'tinyint unsigned': 'unsignedTinyInteger',
        'text': 'text', 'mediumtext': 'mediumText', 'boolean': 'boolean', 'date': 'date',
        'time': 'time', 'datetime': 'dateTime', 'timestamp': 'timestamp', 'json': 'json',
    }
    if t in m:
        s = f"$table->{m[t]}({php_str(n)})"
    elif t == 'varchar':
        s = f"$table->string({php_str(n)}, {sz[0]})"
    elif t == 'char':
        s = f"$table->char({php_str(n)}, {sz[0]})"
    elif t == 'decimal':
        s = f"$table->decimal({php_str(n)}, {sz[0]}, {sz[1]})"
    elif t in ('enum', 'set'):
        vals = ', '.join(php_str(v) for v in c['values'])
        s = f"$table->{t}({php_str(n)}, [{vals}])"
    else:
        raise ValueError(t)
    if c.get('stored_as'):
        s += f"->storedAs({php_str(c['stored_as'])})"
    elif c['nullable']:
        s += '->nullable()'
    if c['default'] is not None:
        if c['default'].upper() == 'CURRENT_TIMESTAMP':
            s += '->useCurrent()'
        else:
            s += f"->default({php_default(c['default'])})"
    if c['primary']:
        s += '->primary()'
    if c['unique']:
        s += f"->unique({php_str(n)})"  # same index name MySQL gives an inline UNIQUE
    return s + ';'


def cols_php(cols):
    return php_str(cols[0]) if len(cols) == 1 else '[' + ', '.join(php_str(c) for c in cols) + ']'


def wrap_doc(lines, indent):
    return '\n'.join(indent + ' * ' + l if l else indent + ' *' for l in lines)


def table_migration(t):
    body = []
    width = 0
    rows = []
    for c in t['columns']:
        rows.append((column_line(c), c['comment']))
    pk = t['primary']
    if pk and len(pk) > 1:
        rows.append((f"$table->primary({cols_php(pk)});", ''))
    for u in t['uniques']:
        rows.append((f"$table->unique({cols_php(u['cols'])}, {php_str(u['name'])});", u['comment']))
    for ix in t['indexes']:
        rows.append((f"$table->index({cols_php(ix['cols'])}, {php_str(ix['name'])});", ix['comment']))
    width = max(len(r[0]) for r in rows)
    width = min(width, 70)
    for code, com in rows:
        body.append('            ' + (code.ljust(width) + '  // ' + com if com else code))
    checks = ''
    if t['checks']:
        lines = []
        for ch in t['checks']:
            expr = re.sub(r'\s+', ' ', ch['expr'])
            sql = f"ALTER TABLE {t['name']} ADD CONSTRAINT {ch['name']} CHECK ({expr})"
            cm = f"  // {ch['comment']}" if ch['comment'] else ''
            lines.append(f"        DB::statement({php_str(sql)});{cm}")
        checks = '\n\n        // CHECK constraints (MySQL 8.0.16+ / MariaDB 10.2+)\n' + '\n'.join(lines)
    doc = ''
    if t['doc']:
        doc = '    /**\n' + wrap_doc(t['doc'], '    ') + '\n     */\n'
    uses = "use Illuminate\\Database\\Migrations\\Migration;\nuse Illuminate\\Database\\Schema\\Blueprint;\n"
    if t['checks']:
        uses += "use Illuminate\\Support\\Facades\\DB;\n"
    uses += "use Illuminate\\Support\\Facades\\Schema;\n"
    return f"""<?php

{uses}
// Generated from database-schema/v4/zoonotic_schema_v4.sql (table {t['name']}).
// Foreign keys are added in {PREFIX}000900_add_foreign_keys.php.
return new class extends Migration
{{
{doc}    public function up(): void
    {{
        Schema::create({php_str(t['name'])}, function (Blueprint $table) {{
{chr(10).join(body)}
        }});{checks}
    }}

    public function down(): void
    {{
        Schema::dropIfExists({php_str(t['name'])});
    }}
}};
"""


def fk_migration(tables):
    ups, downs = [], []
    for t in tables:
        if not t['fks']:
            continue
        lines = []
        for f in t['fks']:
            s = f"$table->foreign({php_str(f['col'])}, {php_str(f['name'])})->references({php_str(f['ref_col'])})->on({php_str(f['ref_table'])})"
            s += {'SET NULL': '->nullOnDelete()', 'CASCADE': '->cascadeOnDelete()',
                  'RESTRICT': '->restrictOnDelete()', 'NO ACTION': '->noActionOnDelete()', None: ''}[f['on_delete']]
            s += ';'
            if f['comment']:
                s += '  // ' + f['comment']
            lines.append('            ' + s)
        ups.append(f"        Schema::table({php_str(t['name'])}, function (Blueprint $table) {{\n" + '\n'.join(lines) + '\n        });')
        dl = ', '.join(php_str(f['name']) for f in t['fks'])
        downs.insert(0, f"        Schema::table({php_str(t['name'])}, function (Blueprint $table) {{\n" +
                     '\n'.join(f"            $table->dropForeign({php_str(f['name'])});" for f in t['fks']) + '\n        });')
    return f"""<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\Schema;

// All foreign keys of schema v4, added after every table exists because some
// tables point at each other (users <-> centers <-> patients).
return new class extends Migration
{{
    public function up(): void
    {{
{chr(10).join(ups)}
    }}

    public function down(): void
    {{
{chr(10).join(downs)}
    }}
}};
"""


def views_migration(sql_text):
    views = re.findall(r'(-- [^\n]*\n(?:-- [^\n]*\n)*)?(CREATE OR REPLACE VIEW (\w+) AS\n.*?;)\n', sql_text, re.S)
    ups, downs = [], []
    for com, body, name in views:
        comment = ''.join('        // ' + l[3:] + '\n' for l in com.strip('\n').split('\n')) if com else ''
        ups.append(f"{comment}        DB::statement(<<<'SQL'\n{body.rstrip(';')}\nSQL);")
        downs.append(f"        DB::statement('DROP VIEW IF EXISTS {name}');")
    return f"""<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Support\\Facades\\DB;

// Views used by the dashboard (copied from schema v4).
return new class extends Migration
{{
    public function up(): void
    {{
{(chr(10) + chr(10)).join(ups)}
    }}

    public function down(): void
    {{
{chr(10).join(downs)}
    }}
}};
""", len(views)


def main():
    tables = parse(SQL)
    for f in glob.glob(os.path.join(MIG, PREFIX + '*.php')):
        os.remove(f)
    for i, t in enumerate(tables, start=1):
        fn = os.path.join(MIG, f"{PREFIX}{i:06d}_create_{t['name']}_table.php")
        open(fn, 'w').write(table_migration(t))
    open(os.path.join(MIG, f'{PREFIX}000900_add_foreign_keys.php'), 'w').write(fk_migration(tables))
    vm, nv = views_migration(open(SQL, encoding='utf8').read())
    open(os.path.join(MIG, f'{PREFIX}000901_create_views.php'), 'w').write(vm)
    print(len(tables), 'table migrations,', sum(len(t['fks']) for t in tables), 'foreign keys,',
          sum(len(t['checks']) for t in tables), 'checks,', nv, 'views')


main()
