# Owner-only helper. Run locally with JDK keytool and authenticated GitHub CLI.
# No keys are sent to ChatGPT, written in the repository, printed or uploaded as artifacts.
$ErrorActionPreference = "Stop"
$repo = "MarkoM123/Monetra"
$envName = "play-upload-signing"
$homeDir = Join-Path $env:USERPROFILE ".monetra-play"
$key = Join-Path $homeDir "upload.p12"
$cert = Join-Path $homeDir "upload-certificate.pem"
$kt = Get-Command keytool -ErrorAction SilentlyContinue
if ($kt) { $keytool = $kt.Source }
elseif ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME "bin\keytool.exe"))) { $keytool = Join-Path $env:JAVA_HOME "bin\keytool.exe" }
else { throw "Install an official JDK or set JAVA_HOME; keytool was not found." }
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw "GitHub CLI (gh) is required." }
gh auth status
if ($LASTEXITCODE -ne 0) { throw "Sign in to GitHub CLI first." }
Write-Host "Before running, create the protected environment '$envName' for this repo and restrict it to main."
Write-Host "Your private key will remain at $key. Backup it and its passphrase separately."
$confirmation = Read-Host "Type SETUP to continue"
if ($confirmation -cne "SETUP") { throw "Cancelled." }
New-Item -ItemType Directory -Force -Path $homeDir | Out-Null
$pw1 = Read-Host "Play upload key password (16+ ASCII characters, store safely)" -AsSecureString
$pw = [System.Net.NetworkCredential]::new("",$pw1).Password
if ($pw.Length -lt 16 -or $pw -notmatch '^[\x21-\x7e]+$') { throw "Use at least 16 printable ASCII characters without spaces." }
if (-not (Test-Path $key)) {
  $pw2 = Read-Host "Confirm password" -AsSecureString
  if ($pw -cne [System.Net.NetworkCredential]::new("",$pw2).Password) { throw "Passwords differ." }
}
try {
  $env:MONETRA_PLAY_PW = $pw
  if (-not (Test-Path $key)) {
    & $keytool -genkeypair -alias monetra-play -keyalg RSA -keysize 3072 -sigalg SHA256withRSA -validity 15000 -dname "CN=Monetra Play Upload" -storetype PKCS12 -keystore $key -storepass:env MONETRA_PLAY_PW
    if ($LASTEXITCODE -ne 0) { throw "Key generation failed." }
  }
  & $keytool -exportcert -rfc -alias monetra-play -keystore $key -storepass:env MONETRA_PLAY_PW -file $cert
  if ($LASTEXITCODE -ne 0) { throw "Key/passphrase verification failed." }
  [Convert]::ToBase64String([IO.File]::ReadAllBytes($key)) | gh secret set MONETRA_PLAY_KEYSTORE_BASE64 --env $envName --repo $repo
  if ($LASTEXITCODE -ne 0) { throw "Could not store upload key secret." }
  $pw | gh secret set MONETRA_PLAY_STORE_PASSWORD --env $envName --repo $repo
  if ($LASTEXITCODE -ne 0) { throw "Could not store passphrase secret." }
  Write-Host "Play upload signing configured. Upload certificate (public): $cert"
  Write-Host "Back up the private key and passphrase separately. Do not replace this key for future updates."
} finally {
  Remove-Item Env:MONETRA_PLAY_PW -ErrorAction SilentlyContinue
  $pw = $null
  if ($pw1) { $pw1.Dispose() }
  if ($pw2) { $pw2.Dispose() }
}
