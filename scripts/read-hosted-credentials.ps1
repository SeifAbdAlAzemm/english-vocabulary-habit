# Captured anonymous-pipe output only. No plaintext files, credential arguments or raw errors.
$ErrorActionPreference = 'Stop'
function Assert-OwnerFile([string]$Path) {
    $item = Get-Item -LiteralPath $Path -Force -ErrorAction Stop
    if ($item.PSIsContainer) { throw 'Invalid file' }
    $walk = $item
    while ($walk) {
        if (($walk.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Invalid path' }
        $walk = $walk.Parent
        if (!$walk -and $item -is [IO.FileInfo]) { $walk = $item.Directory; $item = $walk }
    }
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
    $acl = Get-Acl -LiteralPath $Path
    $rules = @($acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier]))
    if ($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value -or !$rules.Count -or
        @($rules | Where-Object { $_.AccessControlType -eq 'Allow' -and $_.IdentityReference.Value -ne $sid.Value }).Count) { throw 'Invalid access' }
}
function Get-HostedApplicationCredentials([string]$CustodyRoot, $Request) {
    $root = [IO.Path]::GetFullPath($CustodyRoot).TrimEnd([IO.Path]::DirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar
    $manifestPath = [IO.Path]::GetFullPath([string]$Request.manifest)
    if (!$manifestPath.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -or
        [IO.Path]::GetFileName($manifestPath) -ne 'live-environment-manifest.json') { throw 'Invalid custody' }
    Assert-OwnerFile $manifestPath
    if ((Get-Item -LiteralPath $manifestPath).Length -gt 16384) { throw 'Invalid manifest' }
    $m = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
    $cipherPath = [IO.Path]::GetFullPath([string]$m.file)
    if ($cipherPath -ne (Join-Path ([IO.Path]::GetDirectoryName($manifestPath)) 'live-application.dpapi') -or
        $m.owner_sid -ne [Security.Principal.WindowsIdentity]::GetCurrent().User.Value -or
        $m.cipher_sha256 -notmatch '^[a-fA-F0-9]{64}$' -or [string]::IsNullOrWhiteSpace($m.purpose) -or $m.purpose.Length -gt 256) { throw 'Invalid manifest' }
    Assert-OwnerFile $cipherPath
    if ((Get-Item -LiteralPath $cipherPath).Length -gt 131072 -or
        (Get-FileHash -LiteralPath $cipherPath -Algorithm SHA256).Hash -ne $m.cipher_sha256) { throw 'Invalid cipher' }
    Add-Type -AssemblyName System.Security
    $plain = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($cipherPath), [Text.Encoding]::UTF8.GetBytes($m.purpose), [Security.Cryptography.DataProtectionScope]::CurrentUser)
    try {
        $app = [Text.Encoding]::UTF8.GetString($plain) | ConvertFrom-Json
        if ($app.COACH_TARGET_MODE -ne 'hosted' -or $app.COACH_PILOT_OWNER -ne $Request.owner -or $app.COACH_TARGET_ID -ne $Request.target -or
            $app.NEXT_PUBLIC_SUPABASE_URL -ne $Request.origin -or $app.COACH_EXPECTED_SUPABASE_URL -ne $Request.origin -or
            $app.COACH_INSTALLATION_MARKER -ne $Request.marker -or $app.COACH_OFFLINE_ONLY -or $app.VOCABULARY_RUNTIME_TEST -or
            [string]::IsNullOrWhiteSpace($app.COACH_SERVER_SERVICE_ROLE_KEY) -or [string]::IsNullOrWhiteSpace($app.OPENROUTER_API_KEY)) { throw 'Invalid binding' }
        return @{ owner = $app.COACH_PILOT_OWNER; target = $app.COACH_TARGET_ID; origin = $app.NEXT_PUBLIC_SUPABASE_URL;
            marker = $app.COACH_INSTALLATION_MARKER; COACH_SERVER_SERVICE_ROLE_KEY = $app.COACH_SERVER_SERVICE_ROLE_KEY; OPENROUTER_API_KEY = $app.OPENROUTER_API_KEY }
    } finally { [Array]::Clear($plain, 0, $plain.Length) }
}
if ($MyInvocation.InvocationName -ne '.') {
    try {
        [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
        $inputText = [Console]::In.ReadToEnd()
        if ($inputText.Length -gt 16384) { throw 'Invalid request' }
        $request = $inputText | ConvertFrom-Json
        Assert-OwnerFile (Join-Path (Split-Path $PSScriptRoot -Parent) '.env.local')
        $root = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'VocabularyHabitHostedRecovery'
        $result = Get-HostedApplicationCredentials $root $request
        [Console]::Out.Write(($result | ConvertTo-Json -Compress))
    } catch { [Console]::Error.WriteLine('Encrypted Hosted credential read failed.'); exit 1 }
}
