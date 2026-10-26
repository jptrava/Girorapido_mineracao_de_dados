# Infraestrutura VPS — Traefik (Proxy Reverso & SSL Automático)

Esta pasta contém a configuração global do **Traefik** para a VPS.

---

## 🧭 O que é o Traefik e qual o papel dele?

O **Traefik** atua como o **Proxy Reverso** e **Roteador Central** de toda a VPS:
- Ele é o **único** serviço que expõe as portas **80 (HTTP)** e **443 (HTTPS)** para a internet.
- Ele se comunica diretamente com a API do Docker (`/var/run/docker.sock`).
- Ao detectar containers que possuem labels do Traefik, ele cria automaticamente as rotas e gera os certificados SSL gratuitos via **Let's Encrypt**.
- Todos os outros serviços (frontend, backend, bancos ou novas aplicações que você subir no futuro) rodam isolados e se comunicam com o Traefik através da rede Docker compartilhada `traefik-net`.

---

## 🚀 Como subir o Traefik na VPS (Feito apenas 1 vez)

Na sua VPS, o Traefik normalmente roda em uma pasta isolada (ex: `~/traefik` ou a partir desta pasta):

### 1. Criar a rede Docker compartilhada:
```bash
docker network create traefik-net
```

### 2. Criar o arquivo de certificados com permissões seguras:
```bash
touch acme.json
chmod 600 acme.json
```
> **Atenção:** O `chmod 600` é obrigatório para que apenas o proprietário tenha permissão de leitura/escrita, exigência de segurança do Traefik para salvar chaves privadas SSL.

### 3. Ajustar o e-mail no `traefik_docker_config.yml`:
Certifique-se de que a linha `--certificatesresolvers.myresolver.acme.email=...` contém o seu e-mail real para notificações e registro no Let's Encrypt.

### 4. Iniciar o Traefik:
```bash
docker compose -f traefik_docker_config.yml up -d
```

---

## 🔗 Como conectar uma aplicação ao Traefik?

Depois que o Traefik está ativo, **você não mexe mais nele**. 

Para expor qualquer container (como o `frontend` do GiroRápido):
1. Adicione o container na rede externa `traefik-net`.
2. Não exponha a porta `80:80` no host (o Traefik já escuta nela).
3. Insira as labels do Traefik no serviço indicando o domínio (`Host(...)`), entrypoint (`websecure`), certresolver (`myresolver`) e a porta interna (`80`).
