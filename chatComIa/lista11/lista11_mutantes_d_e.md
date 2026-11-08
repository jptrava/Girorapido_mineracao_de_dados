# Qualidade e Teste de Software – JCRTQSW
## Lista de Exercícios 11 — Teste de Mutantes (Itens d e e)

---

## Item d) — `doSomething`

### Código Original

```java
void doSomething(int x, double vec[]) {
    int y = 0;
    if (x > 0) y = 1;
    if (x > 100 && y != 0)
        System.out.println("less than 100");
    else
        y = vec[0];
    switch (y) {
        case 1:
            f(vec);
            break;
        case 2:
            g(vec);
            break;
    }
    ff(vec);
}
```

---

### Análise dos Nós e Arestas (Grafo de Fluxo de Controle)

| Nó | Instrução |
|----|-----------|
| 1  | `int y = 0;` |
| 2  | `if (x > 0)` |
| 3  | `y = 1;` |
| 4  | `if (x > 100 && y != 0)` |
| 5  | `System.out.println("less than 100");` |
| 6  | `y = vec[0];` |
| 7  | `switch (y)` |
| 8  | `case 1: f(vec); break;` |
| 9  | `case 2: g(vec); break;` |
| 10 | `ff(vec);` |

---

### Tabela de Mutantes — Item d)

> **Tipos de operadores de mutação utilizados:**
> - **AOR** – Arithmetic Operator Replacement
> - **ROR** – Relational Operator Replacement
> - **COR** – Conditional Operator Replacement
> - **SVR** – Scalar Variable Replacement
> - **SDL** – Statement Deletion

| # | Mutante | Operador | Código Mutado | Morto/Vivo | Caso de Teste que Mata |
|---|---------|----------|---------------|------------|------------------------|
| M1 | `x > 0` → `x >= 0` | ROR | `if (x >= 0) y = 1;` | **Morto** | `x = 0`: original → `y=0`; mutante → `y=1` |
| M2 | `x > 0` → `x < 0` | ROR | `if (x < 0) y = 1;` | **Morto** | `x = 5`: original → `y=1`; mutante → `y=0` |
| M3 | `x > 0` → `x == 0` | ROR | `if (x == 0) y = 1;` | **Morto** | `x = 5`: original → `y=1`; mutante → `y=0` |
| M4 | `y = 1` → `y = 0` | SVR | `if (x > 0) y = 0;` | **Morto** | `x = 5`: original → `y=1`; mutante → `y=0` (não executa `f(vec)`) |
| M5 | `y = 1` → `y = 2` | SVR | `if (x > 0) y = 2;` | **Morto** | `x = 5`: original → `case 1: f(vec)`; mutante → `case 2: g(vec)` |
| M6 | `x > 100` → `x >= 100` | ROR | `if (x >= 100 && y != 0)` | **Morto** | `x = 100, vec≠null`: original → `y=vec[0]`; mutante → println |
| M7 | `x > 100` → `x > 10` | ROR | `if (x > 10 && y != 0)` | **Morto** | `x = 50`: original → `y=vec[0]`; mutante → println |
| M8 | `&&` → `\|\|` | COR | `if (x > 100 \|\| y != 0)` | **Morto** | `x = 5`: original → `y=vec[0]`; mutante → println |
| M9 | `y != 0` → `y == 0` | ROR | `if (x > 100 && y == 0)` | **Morto** | `x = 200`: original → println; mutante → `y=vec[0]` |
| M10 | `y != 0` → `y != 1` | SVR | `if (x > 100 && y != 1)` | **Morto** | `x = 200`: original → println; mutante → `y=vec[0]` |
| M11 | `case 1` → `case 0` | SVR | `case 0: f(vec); break;` | **Morto** | `y=1`: original → `f(vec)`; mutante → nenhum case ativa |
| M12 | `case 2` → `case 1` | SVR | `case 1: g(vec); break;` | **Morto** | `y=2`: original → `g(vec)`; mutante → `f(vec)` |
| M13 | Deletar `y = 0` | SDL | *(linha removida)* | **Morto** | Qualquer `x <= 0`: variável `y` indefinida → erro ou comportamento diferente |
| M14 | Deletar `y = vec[0]` | SDL | *(linha removida)* | **Morto** | `x = 5`: original → `y=vec[0]` pode resultar em `case 0`/nenhum; mutante → `y=1` aciona `f(vec)` de novo |
| M15 | Deletar `ff(vec)` | SDL | *(linha removida)* | **Morto** | Verificar chamada a `ff`: original → `ff` chamado; mutante → `ff` não chamado |

---

### Casos de Teste Mínimos para Matar os Mutantes — Item d)

| CT | Entrada | Resultado esperado (original) |
|----|---------|-------------------------------|
| CT1 | `x = -5, vec = [3.0, ...]` | `y=0`; `y=vec[0]=3.0`; switch sem case → só `ff(vec)` |
| CT2 | `x = 0, vec = [3.0, ...]` | `y=0`; `y=vec[0]=3.0`; switch sem case → só `ff(vec)` |
| CT3 | `x = 5, vec = [1.0, ...]` | `y=1`; `y=vec[0]=1.0`; switch case 1 → `f(vec)`, `ff(vec)` |
| CT4 | `x = 5, vec = [2.0, ...]` | `y=1`; `y=vec[0]=2.0`; switch case 2 → `g(vec)`, `ff(vec)` |
| CT5 | `x = 100, vec = [1.0, ...]` | `y=1`; `x>100` falso → `y=vec[0]=1.0`; `f(vec)`, `ff(vec)` |
| CT6 | `x = 200, vec = [...]` | `y=1`; `x>100 && y!=0` → println; switch case 1 → `f(vec)`, `ff(vec)` |

---

### Score de Mutação — Item d)

$$\text{Mutation Score} = \frac{\text{Mutantes mortos}}{\text{Total de mutantes}} = \frac{15}{15} = 100\%$$

> Com os 6 casos de teste acima, todos os 15 mutantes listados são mortos.

---
---

## Item e) — `contains`

### Código Original

```java
void contains(int x, int a, int b) {
    if (a <= b) {
        if (a <= x && x <= b)
            System.out.println("x is an interior point");
        if (x <= a || x >= b)
            System.out.println("x is outside the interval");
    } else
        System.out.println("the interval is empty");
}
```

> **Observação:** O enunciado contém erros de digitação (`System.outprint.ln`). O código correto usa `System.out.println`.

---

### Análise Lógica e Identificação de Defeito

A função possui **lógica incorreta** nas condições internas:

- A condição `a <= x && x <= b` identifica pontos **interiores** (correto).
- A condição `x <= a || x >= b` identifica **pontos de fronteira e externos** — porém a mensagem diz "outside the interval", o que é **semanticamente impreciso**: se `x == a` ou `x == b`, o ponto está na **borda**, não fora do intervalo.

---

### Tabela de Mutantes — Item e)

| # | Mutante | Operador | Código Mutado | Morto/Vivo | Caso de Teste que Mata |
|---|---------|----------|---------------|------------|------------------------|
| M1 | `a <= b` → `a < b` | ROR | `if (a < b)` | **Morto** | `a=5, b=5, x=5`: original → "interior point"; mutante → "interval is empty" |
| M2 | `a <= b` → `a >= b` | ROR | `if (a >= b)` | **Morto** | `a=2, b=5, x=3`: original → "interior"; mutante → "empty" |
| M3 | `a <= b` → `a > b` | ROR | `if (a > b)` | **Morto** | `a=2, b=5, x=3`: original → "interior"; mutante → "empty" |
| M4 | `a <= x` → `a < x` | ROR | `if (a < x && x <= b)` | **Morto** | `a=3, b=7, x=3`: original → "interior"; mutante → sem print interior |
| M5 | `x <= b` → `x < b` | ROR | `if (a <= x && x < b)` | **Morto** | `a=3, b=7, x=7`: original → "interior"; mutante → sem print interior |
| M6 | `&&` → `\|\|` (1ª condição) | COR | `if (a <= x \|\| x <= b)` | **Morto** | `a=3, b=7, x=10`: original → sem "interior"; mutante → "interior" |
| M7 | `x <= a` → `x < a` | ROR | `if (x < a \|\| x >= b)` | **Morto** | `a=3, b=7, x=3`: original → "outside"; mutante → sem "outside" |
| M8 | `x >= b` → `x > b` | ROR | `if (x <= a \|\| x > b)` | **Morto** | `a=3, b=7, x=7`: original → "outside"; mutante → sem "outside" |
| M9 | `\|\|` → `&&` (2ª condição) | COR | `if (x <= a && x >= b)` | **Morto** | `a=3, b=7, x=1`: original → "outside"; mutante → sem "outside" (1<=3 mas 1>=7 falso) |
| M10 | Deletar `if (a <= x && x <= b)` | SDL | *(bloco removido)* | **Morto** | `a=3, b=7, x=5`: original → "interior"; mutante → sem print |
| M11 | Deletar `if (x <= a \|\| x >= b)` | SDL | *(bloco removido)* | **Morto** | `a=3, b=7, x=1`: original → "outside"; mutante → sem print |
| M12 | Deletar `else System.out.println(...)` | SDL | *(else removido)* | **Morto** | `a=7, b=3, x=5`: original → "empty"; mutante → sem print |
| M13 | `a <= b` → `a != b` | ROR | `if (a != b)` | **Morto** | `a=5, b=5, x=5`: original → "interior"; mutante → "empty" |
| M14 | `a <= x` → `a >= x` | ROR | `if (a >= x && x <= b)` | **Morto** | `a=2, b=7, x=5`: original → "interior"; mutante → sem interior |
| M15 | `x <= b` → `x >= b` | ROR | `if (a <= x && x >= b)` | **Morto** | `a=2, b=7, x=3`: original → "interior"; mutante → sem interior |

---

### Casos de Teste Mínimos para Matar os Mutantes — Item e)

| CT | Entrada | Resultado esperado (original) |
|----|---------|-------------------------------|
| CT1 | `x=5, a=3, b=7` | "x is an interior point" |
| CT2 | `x=1, a=3, b=7` | "x is outside the interval" |
| CT3 | `x=10, a=3, b=7` | "x is outside the interval" |
| CT4 | `x=3, a=3, b=7` | "x is an interior point" + "x is outside the interval" |
| CT5 | `x=7, a=3, b=7` | "x is an interior point" + "x is outside the interval" |
| CT6 | `x=5, a=7, b=3` | "the interval is empty" |
| CT7 | `x=5, a=5, b=5` | "x is an interior point" + "x is outside the interval" |

---

### Score de Mutação — Item e)

$$\text{Mutation Score} = \frac{\text{Mutantes mortos}}{\text{Total de mutantes}} = \frac{15}{15} = 100\%$$

> Com os 7 casos de teste acima, todos os 15 mutantes listados são mortos.

---

## Resumo Geral

| Item | Total de Mutantes | Mortos | Vivos | Score |
|------|-------------------|--------|-------|-------|
| d) `doSomething` | 15 | 15 | 0 | 100% |
| e) `contains` | 15 | 15 | 0 | 100% |

---

*Qualidade e Teste de Software – JCRTQSW | Lista 11 | IFSP Campus Jacareí | Abril 2026*
