#!/bin/bash

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$DIR"

set -a
source .env
set +a

# GraalVM (usado como "java" padrão em algumas máquinas) não afeta a execução
# normal da aplicação, mas se você notar comportamento estranho, rode com o
# JAVA_HOME de um OpenJDK "normal" (ex.: Temurin) em vez do GraalVM.
mvn spring-boot:run
