$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if (!(Test-Path .env) -and !$env:DB_PASSWORD) {
        throw 'Set DB_PASSWORD in .env (see .env.example) or in the environment.'
    }
    $preparedJdk = Join-Path $env:TEMP 'memrise-devkit\jdk21.0.13_1'
    if (!$env:JAVA_HOME -and (Test-Path "$preparedJdk\bin\java.exe")) { $env:JAVA_HOME = $preparedJdk }
    $javaBin = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME 'bin\java.exe' } else { 'java.exe' }
    $maven = Get-Command mvn.cmd -ErrorAction SilentlyContinue
    $mavenBin = if ($maven) { $maven.Source } else { Join-Path $env:TEMP 'memrise-devkit\apache-maven-3.9.11\bin\mvn.cmd' }
    if (!$env:TTS_PYTHON) {
        if (!(Test-Path '.venv\Scripts\python.exe') -and !(Test-Path '.venv\bin\python.exe')) {
            & python -m venv .venv
            if ($LASTEXITCODE) { throw 'Python venv failed.' }
        }
        $env:TTS_PYTHON = (Get-Item -Path '.venv\Scripts\python.exe','.venv\bin\python.exe' -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
    }
    & $env:TTS_PYTHON -m pip install --disable-pip-version-check -r audio/requirements.txt
    if ($LASTEXITCODE) { throw 'edge-tts installation failed.' }
    if (!(Test-Path frontend/node_modules)) {
        & npm.cmd --prefix frontend ci
        if ($LASTEXITCODE) { throw 'React dependency installation failed.' }
    }
    & npm.cmd --prefix frontend run build
    if ($LASTEXITCODE) { throw 'React build failed.' }
    Push-Location backend
    try {
        & $mavenBin -q package
        if ($LASTEXITCODE) { throw 'Spring Boot build failed.' }
        Write-Host 'Vuon Tu: http://127.0.0.1:8188'
        & $javaBin -jar target/vuontu-1.0.0.jar
        if ($LASTEXITCODE) { throw 'Spring Boot exited with an error.' }
    } finally { Pop-Location }
} finally { Pop-Location }
