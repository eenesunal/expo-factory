-- Cihaz push token'ları. Bir kullanıcının birden fazla cihazı olabilir; token
-- benzersiz (aynı cihaz yeniden kurulunca yeni token alır, eskisi ölür).
create table if not exists push_tokens (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  expo_push_token text not null unique,
  platform text,
  updated_at timestamptz not null default now()
);

create index if not exists push_tokens_user_idx on push_tokens (user_id);

alter table push_tokens enable row level security;

-- Kullanıcı yalnızca kendi token'ını okur/siler; kayıt aşağıdaki
-- register_push_token ile yapılır. Gönderim tarafı (send-push edge function)
-- service_role ile RLS'i bypass eder.
drop policy if exists "Kullanıcılar kendi token'larını görebilir" on push_tokens;
create policy "Kullanıcılar kendi token'larını görebilir"
  on push_tokens for select
  using (auth.uid() = user_id);

drop policy if exists "Kullanıcılar kendi token'ını silebilir" on push_tokens;
create policy "Kullanıcılar kendi token'ını silebilir"
  on push_tokens for delete
  using (auth.uid() = user_id);

-- Cihazın token'ını o an açık olan hesaba yazar. security definer ŞART: token
-- önce anonim kimliğe kaydedilir; kullanıcı sonra var olan hesabına girince RLS
-- o satırı devralmasına izin vermiyor ve hesaba giden bildirimler telefona
-- ulaşmıyordu. Token'ı bilen herkes onu üzerine alabilir — başka kullanıcılara
-- gösterme.
create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into push_tokens (user_id, expo_push_token, platform)
    values (auth.uid(), p_token, p_platform)
    on conflict (expo_push_token) do update
      set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
$$;

revoke all on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;
