param([Parameter(Mandatory=$true)][string]$RunRoot)
$ErrorActionPreference = 'Stop'
$phase = 'fixture_setup'
try {
    . (Join-Path $PSScriptRoot '../../scripts/read-hosted-credentials.ps1')
    Add-Type -AssemblyName System.Security
    $null = New-Item -ItemType Directory -Path $RunRoot -ErrorAction Stop
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
    function Protect-File([string]$Path) {
        $acl = Get-Acl -LiteralPath $Path
        $acl.SetOwner($sid)
        $acl.SetAccessRuleProtection($true, $false)
        foreach ($rule in @($acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]))) { $null=$acl.RemoveAccessRuleSpecific($rule) }
        $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($sid, 'FullControl', 'Allow'))
        Set-Acl -LiteralPath $Path -AclObject $acl
    }
    $manifest = Join-Path $RunRoot 'live-environment-manifest.json'
    $cipher = Join-Path $RunRoot 'live-application.dpapi'
    $request = @{ manifest=$manifest; owner='22222222-2222-4222-8222-222222222222'; target='11111111-1111-4111-8111-111111111111'; origin='https://synthetic.supabase.co'; marker=('hosted_' + ('0' * 32)) }
    $app = @{ COACH_TARGET_MODE='hosted'; COACH_PILOT_OWNER=$request.owner; COACH_TARGET_ID=$request.target; NEXT_PUBLIC_SUPABASE_URL=$request.origin; COACH_EXPECTED_SUPABASE_URL=$request.origin;
        COACH_INSTALLATION_MARKER=$request.marker; COACH_SERVER_SERVICE_ROLE_KEY='synthetic-service'; OPENROUTER_API_KEY='synthetic-provider'; PGPASSWORD='synthetic-operator-excluded' }
    $purpose = 'synthetic-hosted-custody-fixture'
    $bytes = [Text.Encoding]::UTF8.GetBytes(($app | ConvertTo-Json -Compress))
    try { [IO.File]::WriteAllBytes($cipher, [Security.Cryptography.ProtectedData]::Protect($bytes,[Text.Encoding]::UTF8.GetBytes($purpose),[Security.Cryptography.DataProtectionScope]::CurrentUser)) }
    finally { [Array]::Clear($bytes,0,$bytes.Length) }
    Protect-File $cipher
    $m = @{ file=$cipher; owner_sid=$sid.Value; purpose=$purpose; cipher_sha256=(Get-FileHash -LiteralPath $cipher -Algorithm SHA256).Hash }
    function Save-Manifest { $existing=Test-Path -LiteralPath $manifest; [IO.File]::WriteAllText($manifest,($m | ConvertTo-Json -Compress)); if (!$existing) { Protect-File $manifest } }
    Save-Manifest
    $phase = 'valid_projection'
    $result = Get-HostedApplicationCredentials $RunRoot $request
    if ($result.Count -ne 6 -or $result.ContainsKey('PGPASSWORD') -or $result.COACH_SERVER_SERVICE_ROLE_KEY -ne $app.COACH_SERVER_SERVICE_ROLE_KEY -or $result.OPENROUTER_API_KEY -ne $app.OPENROUTER_API_KEY) { throw 'Projection failed' }
    $checks = 1
    foreach ($name in @('owner','target','origin','marker')) {
        $phase = 'binding_rejection'
        $bad = $request.Clone(); $bad[$name]='wrong'; $rejected=$false
        try { $null=Get-HostedApplicationCredentials $RunRoot $bad } catch { $rejected=$true }
        if (!$rejected) { throw 'Binding rejection failed' }; $checks++
    }
    $phase = 'path_rejection'
    $bad = $request.Clone(); $bad.manifest=Join-Path (Split-Path $RunRoot -Parent) 'live-environment-manifest.json'
    $rejected=$false; try { $null=Get-HostedApplicationCredentials $RunRoot $bad } catch { $rejected=$true }
    if (!$rejected) { throw 'Path rejection failed' }; $checks++
    $phase = 'checksum_rejection'
    $originalHash=$m.cipher_sha256; $m.cipher_sha256='0' * 64; Save-Manifest
    $rejected=$false; try { $null=Get-HostedApplicationCredentials $RunRoot $request } catch { $rejected=$true }
    if (!$rejected) { throw 'Checksum rejection failed' }; $checks++
    $m.cipher_sha256=$originalHash; Save-Manifest
    $phase = 'decryption_rejection'
    $originalPurpose=$m.purpose; $m.purpose='incorrect-entropy'; Save-Manifest
    $rejected=$false; try { $null=Get-HostedApplicationCredentials $RunRoot $request } catch { $rejected=$true }
    if (!$rejected) { throw 'Decryption rejection failed' }; $checks++
    $m.purpose=$originalPurpose; Save-Manifest
    $phase = 'access_rejection'
    $broad = Join-Path $RunRoot 'broad-access-fixture.txt'
    [IO.File]::WriteAllText($broad,'Synthetic access-control fixture only.')
    $acl=Get-Acl -LiteralPath $broad
    $acl.SetOwner($sid)
    $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new('S-1-1-0'),'Read','Allow'))
    Set-Acl -LiteralPath $broad -AclObject $acl
    $rejected=$false; try { Assert-OwnerFile $broad } catch { $rejected=$true }
    if (!$rejected) { throw 'Access rejection failed' }; $checks++
    [Console]::Out.WriteLine("Synthetic encrypted custody: $checks checks passed.")
} catch { [Console]::Error.WriteLine("Synthetic encrypted custody fixture failed: $phase; line $($_.InvocationInfo.ScriptLineNumber); $($_.Exception.GetType().Name)."); exit 1 }
