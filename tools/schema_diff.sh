#!/bin/bash
# usage: schema_diff.sh dbA dbB  -> compares tables, columns, indexes, FKs, checks, views
A=$1; B=$2
q() { mysql -uroot -N -e "$1" ; }
dump() {
  D=$1
  q "select 'T', table_name, table_type, engine, table_collation from information_schema.tables where table_schema='$D' and table_name not in ('migrations','jobs','job_batches','failed_jobs','personal_access_tokens') order by 2"
  q "select 'C', table_name, ordinal_position, column_name, column_type, is_nullable, ifnull(column_default,'<none>'), extra, ifnull(generation_expression,''), ifnull(collation_name,'') from information_schema.columns where table_schema='$D' and table_name not in ('migrations','jobs','job_batches','failed_jobs','personal_access_tokens') order by 2,3"
  q "select 'I', table_name, index_name, non_unique, seq_in_index, column_name from information_schema.statistics where table_schema='$D' and table_name not in ('migrations','jobs','job_batches','failed_jobs','personal_access_tokens') order by 2,3,5"
  q "select 'F', r.table_name, r.constraint_name, k.column_name, r.referenced_table_name, k.referenced_column_name, r.update_rule, r.delete_rule from information_schema.referential_constraints r join information_schema.key_column_usage k on k.constraint_schema=r.constraint_schema and k.constraint_name=r.constraint_name and k.table_name=r.table_name where r.constraint_schema='$D' order by 2,3"
  q "select 'K', t.table_name, c.constraint_name, replace(replace(c.check_clause, '\`', ''), ' ', '') from information_schema.check_constraints c join information_schema.table_constraints t on t.constraint_schema = c.constraint_schema and t.constraint_name = c.constraint_name and t.constraint_type = 'CHECK' where c.constraint_schema='$D' order by 2,3"
  q "select 'V', table_name, replace(view_definition, '\`$D\`.', '') from information_schema.views where table_schema='$D' order by 2"
}
dump $A > /tmp/schema_$A.txt
dump $B > /tmp/schema_$B.txt
wc -l /tmp/schema_$A.txt /tmp/schema_$B.txt
diff /tmp/schema_$A.txt /tmp/schema_$B.txt && echo "IDENTICAL: $A and $B"
