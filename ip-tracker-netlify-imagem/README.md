# IP Tracker — Netlify

Projeto inicial com duas interfaces separadas no mesmo projeto Netlify:
- Site público: `/`
- Painel administrativo: `/admin/`
- API: Netlify Functions
- Armazenamento: Netlify Blobs

## 1. Publicar no Netlify
1. Extraia o ZIP.
2. Envie a pasta para um repositório GitHub.
3. No Netlify, escolha **Add new site → Import an existing project** e conecte o repositório.
4. Build command: deixe vazio.
5. Publish directory: `public`
6. Functions directory: `netlify/functions` (normalmente detectado pelo `netlify.toml`).

## 2. Variáveis obrigatórias
No Netlify, abra **Site configuration → Environment variables** e crie:
- `ADMIN_USER` = um nome de usuário escolhido por você
- `ADMIN_PASSWORD` = uma senha forte e exclusiva (não use a senha de outros serviços)
- `SESSION_SECRET` = uma chave aleatória longa, com pelo menos 32 caracteres

Depois de salvar, faça um novo deploy.

## 3. Endereços
- Site público: `https://SEU-SITE.netlify.app/`
- Painel separado: `https://SEU-SITE.netlify.app/admin/`

As páginas são separadas e o painel exige login. Se quiser um subdomínio como `admin.seudominio.com`, adicione o domínio personalizado no Netlify e configure o DNS como alias do mesmo site; isso exige possuir o domínio.

## 4. Privacidade e funcionamento
O site informa o visitante e só registra o IP após a pessoa aceitar o aviso. O IP é obtido no servidor pelo cabeçalho fornecido pelo Netlify, não por um campo editável no navegador. O painel é privado e a API exige sessão autenticada.

A localização é aproximada e consultada sob demanda via IPinfo. Para uso público/comercial, mantenha informação clara sobre a finalidade, base legal, retenção e canal de contato conforme a LGPD. Não use os dados para identificar, perseguir ou expor pessoas.

## 5. Limitações
- Netlify Blobs armazena os registros sem precisar configurar um banco externo.
- O painel mostra os últimos 200 registros.
- Não há captura de endereço residencial exato; geolocalização por IP pode errar, especialmente com VPN, rede móvel ou CGNAT.
