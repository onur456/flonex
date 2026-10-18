-- Один раз в Supabase → SQL Editor. Canva на проде пишет строку от сеанса пользователя.
revoke all on public.canva_connections from anon;
grant select, insert, update, delete on public.canva_connections to authenticated;

drop policy if exists "canva_connections_own" on public.canva_connections;
create policy "canva_connections_own"
  on public.canva_connections
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
