"""Generate one Eloquent model per v4 table: table name, keys, fillable,
casts and relations taken from the foreign keys.
Usage: python mkmodels.py schema.sql web/   (User.php is written by hand and skipped)"""
import os, re, sys
from schema_parse import parse

SQL, WEB = sys.argv[1], sys.argv[2]
OUT = os.path.join(WEB, 'app', 'Models')
SKIP = {'users'}  # hand-written
AUDITED = {'centers', 'patients', 'patient_guardians', 'patient_transfers', 'case_reports', 'animal_bite_details',
           'vaccination_schedules', 'data_uploads', 'case_counts', 'center_reports', 'ml_models', 'prediction_runs',
           'alerts', 'diseases', 'disease_form_fields', 'disease_vaccines', 'rabies_regimens', 'disease_symptoms',
           'symptoms', 'animals', 'risk_thresholds', 'health_contents', 'health_advisories'}
# personal data: the audit log records that it changed, not the value (RA 10173)
MASK = {'patients': ['first_name', 'middle_name', 'last_name', 'mobile_number', 'house_no', 'street_address', 'philhealth_no', 'birthdate'],
        'patient_guardians': ['full_name', 'mobile_number', 'house_no', 'street_address', 'birthdate']}
EXTRA = {
    'roles': '''    public const ADMIN = 'administrator';   // CHO / CESU
    public const CO_ADMIN = 'co_admin';     // owner of one accredited center
    public const NURSE = 'nurse';
    public const PATIENT = 'patient';

    public const STAFF = [self::ADMIN, self::CO_ADMIN, self::NURSE];

''',
    'diseases': '''    public const ANIMAL_BITE = 'ANIMAL_BITE';
    public const RABIES = 'RABIES';
    public const LEPTOSPIROSIS = 'LEPTOSPIROSIS';
    public const SALMONELLOSIS = 'SALMONELLOSIS';

    public static function idFor(string $code): int
    {
        return (int) static::where('code', $code)->value('id');
    }

''',
}


def singular(w):
    if w == 'data':
        return w
    if w.endswith('ies'):
        return w[:-3] + 'y'
    if w.endswith('s'):
        return w[:-1]
    return w


def studly(s):
    return ''.join(p[:1].upper() + p[1:] for p in s.split('_'))


def camel(s):
    st = studly(s)
    return st[:1].lower() + st[1:]


def model_name(table):
    parts = table.split('_')
    parts[-1] = singular(parts[-1])
    return studly('_'.join(parts))


def plural_camel(table):
    return camel(table)


def cast_for(c):
    t = c['type']
    if t == 'boolean':
        return 'boolean'
    if t == 'json':
        return 'array'
    if t == 'date':
        return 'date:Y-m-d'
    if t in ('datetime', 'timestamp') and c['name'] not in ('created_at', 'updated_at'):
        return 'datetime'
    if t == 'decimal':
        return 'float'
    return None


def main():
    tables = parse(SQL)
    by_name = {t['name']: t for t in tables}
    # inverse relations
    inverse = {t['name']: [] for t in tables}
    for t in tables:
        pkcols = t['primary'] or []
        uniq = {c['name'] for c in t['columns'] if c['unique']}
        for f in t['fks']:
            parent = f['ref_table']
            canonical = f['col'] == singular(parent) + '_id' or (parent == 'animal_bite_details' and f['col'] == 'case_report_id')
            if not canonical or parent == t['name']:
                continue
            one = (pkcols == [f['col']]) or (f['col'] in uniq)
            inverse[parent].append((t['name'], f['col'], f['ref_col'], one))

    for t in tables:
        if t['name'] in SKIP:
            continue
        cls = model_name(t['name'])
        cols = [c['name'] for c in t['columns']]
        generated = [c['name'] for c in t['columns'] if c.get('stored_as')]
        pk = t['primary']
        props = []
        props.append(f"    protected $table = '{t['name']}';")
        if pk and len(pk) == 1 and pk[0] != 'id':
            props.append(f"    protected $primaryKey = '{pk[0]}';")
            col = next(c for c in t['columns'] if c['name'] == pk[0])
            props.append('    public $incrementing = false;')
            if col['type'] in ('enum', 'varchar', 'char'):
                props.append("    protected $keyType = 'string';")
        elif pk and len(pk) > 1:
            props.append(f"    // Composite primary key ({', '.join(pk)}): Eloquent has no composite keys,")
            props.append('    // so insert with create() and update or delete with where(...) queries.')
            props.append('    protected $primaryKey = null;')
            props.append('    public $incrementing = false;')
        has_c, has_u = 'created_at' in cols, 'updated_at' in cols
        if not has_c and not has_u:
            props.append('    public $timestamps = false;')
        elif has_c and not has_u:
            props.append('    const UPDATED_AT = null;')
        elif has_u and not has_c:
            props.append('    const CREATED_AT = null;')
        auto_id = [c['name'] for c in t['columns'] if c['auto_increment']]
        fillable = [c for c in cols if c not in auto_id and c not in generated and c not in ('created_at', 'updated_at')]
        props.append('')
        props.append('    protected $fillable = [')
        line = '        '
        for f_ in fillable:
            piece = f"'{f_}', "
            if len(line) + len(piece) > 100:
                props.append(line.rstrip())
                line = '        '
            line += piece
        props.append(line.rstrip().rstrip(','))
        props.append('    ];')
        casts = [(c['name'], cast_for(c)) for c in t['columns'] if cast_for(c)]
        methods = []
        if casts:
            methods.append('    protected function casts(): array\n    {\n        return [\n' +
                           '\n'.join(f"            '{n}' => '{v}'," for n, v in casts) + '\n        ];\n    }')
        used_names = set(cols)
        rels = []
        for f in t['fks']:
            col = f['col']
            base = col[:-3] if col.endswith('_id') else col
            name = camel(base)
            if name in used_names or name in [r[0] for r in rels]:
                name = camel(base + '_record')
            rel_cls = 'User' if f['ref_table'] == 'users' else model_name(f['ref_table'])
            owner_key = '' if f['ref_col'] == 'id' else f", '{f['ref_col']}'"
            rels.append((name, f"    public function {name}(): BelongsTo\n    {{\n        return $this->belongsTo({rel_cls}::class, '{col}'{owner_key});\n    }}"))
        for child, col, refcol, one in inverse[t['name']]:
            ccls = model_name(child)
            if one:
                name = camel(model_name(child)[0].lower() + model_name(child)[1:])
                name = name[0].lower() + name[1:]
                kind, ret = 'hasOne', 'HasOne'
            else:
                name = plural_camel(child)
                kind, ret = 'hasMany', 'HasMany'
            if name in used_names or name in [r[0] for r in rels]:
                continue
            local = '' if refcol == 'id' else f", '{refcol}'"
            rels.append((name, f"    public function {name}(): {ret}\n    {{\n        return $this->{kind}({ccls}::class, '{col}'{local});\n    }}"))
        uses = ['use Illuminate\\Database\\Eloquent\\Model;']
        kinds = {'BelongsTo', 'HasMany', 'HasOne'}
        for k in sorted(kinds):
            if any(f'): {k}' in r[1] for r in rels):
                uses.append(f'use Illuminate\\Database\\Eloquent\\Relations\\{k};')
        doc = ''
        if t['doc']:
            doc = '/**\n' + '\n'.join(' * ' + l if l else ' *' for l in t['doc']) + '\n */\n'
        head = ''
        if t['name'] in AUDITED:
            head += '    use Auditable;\n\n'
            uses.append('use App\\Models\\Concerns\\Auditable;')
        if t['name'] in MASK:
            head += '    /** Personal data: audit_logs keeps "***" instead of the value. */\n'
            head += '    protected array $auditMask = [' + ', '.join(f"'{m}'" for m in MASK[t['name']]) + '];\n\n'
        body = head + EXTRA.get(t['name'], '') + '\n'.join(props)
        if methods or rels:
            body += '\n\n' + '\n\n'.join(methods + [r[1] for r in rels])
        php = f"""<?php

namespace App\\Models;

{chr(10).join(sorted(uses))}

// Generated from schema v4 (table {t['name']}). Safe to edit by hand.
{doc}class {cls} extends Model
{{
{body}
}}
"""
        open(os.path.join(OUT, cls + '.php'), 'w').write(php)
    print('models written:', len(tables) - len(SKIP))


main()
