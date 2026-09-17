#!/bin/bash

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$DIR"

set -a
source .env
set +a

# O Mockito usa o Byte Buddy para criar mocks inline, o que exige que o agente
# se auto-anexe à própria JVM. Em GraalVM (comum como "java" padrão em algumas
# máquinas), isso falha com "Could not initialize inline Byte Buddy mock maker"
# / "Unknown Java version: 0" — um problema de detecção de versão do GraalVM,
# não do Mockito ou do projeto. Se detectado, usa o primeiro OpenJDK "normal"
# encontrado no sistema em vez do GraalVM.
if java -version 2>&1 | grep -qi graalvm; then
    FOUND_JDK=""
    for candidate in \
        /usr/lib/jvm/java-21-openjdk-amd64 \
        /usr/lib/jvm/java-21-openjdk \
        /usr/lib/jvm/temurin-21-jdk-amd64
    do
        if [ -x "$candidate/bin/java" ]; then
            FOUND_JDK="$candidate"
            break
        fi
    done

    if [ -n "$FOUND_JDK" ]; then
        echo "Aviso: 'java' padrão é GraalVM (quebra mocks inline do Mockito)." >&2
        echo "Usando OpenJDK em $FOUND_JDK para rodar os testes." >&2
        export JAVA_HOME="$FOUND_JDK"
    else
        echo "Aviso: 'java' padrão é GraalVM e nenhum OpenJDK alternativo foi encontrado" >&2
        echo "nos caminhos conhecidos. Os testes com Mockito podem falhar — instale um" >&2
        echo "OpenJDK 21 (ex.: Temurin) ou exporte JAVA_HOME manualmente." >&2
    fi
fi

mvn test
