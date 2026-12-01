$ErrorActionPreference = "Stop"

$file = "C:\MOMENTUM\services\core-api\src\auth\invitation.service.ts"

$content = [System.IO.File]::ReadAllText($file)

$oldType = @'
): Promise<{
  organizationId: string;
  userId: string;
  code: string;
  expiresAt: string;
}> {
'@

$newType = @'
): Promise<{
  organizationId: string;
  userId: string;
  username: string;
  code: string;
  expiresAt: string;
}> {
'@

$oldReturn = @'
    return {
      organizationId,
      userId: user.id,
      code: invitation.code,
      expiresAt: invitation.expiresAt.toISOString(),
    };
'@

$newReturn = @'
    return {
      organizationId,
      userId: user.id,
      username: user.username,
      code: invitation.code,
      expiresAt: invitation.expiresAt.toISOString(),
    };
'@

$typeCount = ([regex]::Matches($content, [regex]::Escape($oldType))).Count
$returnCount = ([regex]::Matches($content, [regex]::Escape($oldReturn))).Count

if ($typeCount -ne 1 -or $returnCount -ne 1) {
    Write-Host "SAFETY STOP: expected exactly one match for each replacement." -ForegroundColor Red
    Write-Host "Type matches: $typeCount"
    Write-Host "Return matches: $returnCount"
    Write-Host "No file was changed."
    exit 1
}

$backup = "$file.backup_username_fix_$(Get-Date -Format 'yyyyMMdd_HHmmss')"

Copy-Item -LiteralPath $file -Destination $backup

$content = $content.Replace($oldType, $newType)
$content = $content.Replace($oldReturn, $newReturn)

[System.IO.File]::WriteAllText(
    $file,
    $content,
    [System.Text.UTF8Encoding]::new($false)
)

Write-Host "BACKUP CREATED: $backup" -ForegroundColor Green
Write-Host "UPDATED: invitation.service.ts" -ForegroundColor Green
Write-Host "USERNAME TYPE FIX COMPLETE" -ForegroundColor Greenз