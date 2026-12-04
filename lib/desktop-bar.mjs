import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * 构建 Windows WPF 无边框置顶透明「高清桌面宠物 + 多会话交互胶囊」脚本
 * 特点：
 * 1. 支持 32 位全透明高清精灵表（sprite:帧数:路径）与自定义多帧 GIF，边缘丝滑无锯齿，移除了遮挡头顶的文字标签；
 * 2. 丝滑交互手感：自研 >5px 阈值拖拽与轻点分离（告别 DragMove 吞点击），支持鼠标来回“撸猫”触发眯眼呼噜冒爱心（love 态）、双击猫咪唤起窗口、悬停浮现快捷收起/恢复微胶囊；
 * 3. 下方一个会话一条毛玻璃胶囊：悬停高亮、点击直达对应会话、点右侧独立圆钮 ✕ 仅暂隐单条而不关闭桌面宠物。
 */
export function buildDesktopBarPsScript() {
  return String.raw`param(
  [int]$ControlPort,
  [string]$ControlToken,
  [int]$ParentPid,
  [string]$SpritePath = '',
  [int]$SpriteFrameCount = 23,
  [int]$InitX = -99999,
  [int]$InitY = -99999
)

Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase,System.Drawing

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CrWinFocus {
  [StructLayout(LayoutKind.Sequential)]
  public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll")]
  public static extern bool GetCursorPos(out POINT lpPoint);
  [DllImport("user32.dll")]
  public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")]
  public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")]
  public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")]
  public static extern short GetAsyncKeyState(int vKey);
  public static void FocusHandle(IntPtr hWnd) {
    if (hWnd == IntPtr.Zero) return;
    if (IsIconic(hWnd)) { ShowWindowAsync(hWnd, 9); }
    SetForegroundWindow(hWnd);
  }
  public static int[] PollKeyStates(int[] vkeys) {
    int n = vkeys.Length;
    int[] res = new int[n];
    for (int i = 0; i < n; i++) {
      short st = GetAsyncKeyState(vkeys[i]);
      int down = ((st & 0x8000) != 0) ? 1 : 0;
      int tapped = ((st & 0x0001) != 0) ? 2 : 0;
      res[i] = down | tapped;
    }
    return res;
  }
}
"@ -ErrorAction SilentlyContinue

[string]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Context Ring PetBar"
        WindowStyle="None"
        AllowsTransparency="True"
        Background="Transparent"
        Topmost="True"
        ShowInTaskbar="False"
        SizeToContent="WidthAndHeight"
        ResizeMode="NoResize"
        UseLayoutRounding="True">
  <StackPanel x:Name="RootStack" Orientation="Vertical" Margin="8" HorizontalAlignment="Center">
    <Grid Height="42" Margin="0,0,0,2">
      <Border x:Name="BubbleBorder"
              Visibility="Collapsed"
              VerticalAlignment="Bottom"
              HorizontalAlignment="Center"
              MaxWidth="268"
              CornerRadius="13"
              Padding="11,5,11,5"
              Background="#F2131A26"
              BorderBrush="#8864748B"
              BorderThickness="1"
              Cursor="Hand">
        <Border.Effect>
          <DropShadowEffect BlurRadius="12" ShadowDepth="2" Opacity="0.28" Color="#000000"/>
        </Border.Effect>
        <TextBlock x:Name="BubbleText"
                   TextWrapping="Wrap"
                   Foreground="#F8FAFC"
                   FontSize="11.5"
                   FontWeight="SemiBold"
                   FontFamily="Microsoft YaHei UI, Segoe UI"/>
      </Border>
    </Grid>

    <Grid x:Name="PetHeroGrid"
          Width="236"
          HorizontalAlignment="Center"
          Margin="0,0,0,3"
          Background="Transparent">
      <Grid x:Name="PetStage"
            Width="148"
            Height="108"
            HorizontalAlignment="Center"
            VerticalAlignment="Top"
            Panel.ZIndex="1"
            Background="Transparent"
            Cursor="Hand"
            ToolTip="轻点或来回抚摸撸猫 · 双击唤起窗口 · 按住任意处拖动 · 右键更多选项">
        <Grid.ContextMenu>
          <ContextMenu x:Name="PetMenu">
            <MenuItem x:Name="MenuKeyboardBtn" Header="隐藏猫咪键盘"/>
            <MenuItem x:Name="MenuCollapseBtn" Header="展开近期会话列表"/>
            <MenuItem x:Name="MenuRestoreBtn" Header="恢复已隐藏会话条"/>
            <Separator/>
            <MenuItem x:Name="MenuClosePetBtn" Header="关闭桌面宠物"/>
          </ContextMenu>
        </Grid.ContextMenu>

        <Ellipse x:Name="MoodHalo"
                 Width="76"
                 Height="76"
                 Fill="#2222C55E"
                 HorizontalAlignment="Center"
                 VerticalAlignment="Top"
                 Margin="0,10,0,0"
                 Visibility="Collapsed"/>

        <Image x:Name="PetImage"
               Width="108"
               Height="108"
               Stretch="Uniform"
               RenderOptions.BitmapScalingMode="HighQuality"
               HorizontalAlignment="Center"
               VerticalAlignment="Top">
          <Image.RenderTransform>
            <TransformGroup>
              <ScaleTransform x:Name="PetScaleTransform" ScaleX="1" ScaleY="1" CenterX="54" CenterY="72"/>
              <RotateTransform x:Name="PetRotateTransform" Angle="0" CenterX="54" CenterY="68"/>
              <TranslateTransform x:Name="PetBobTransform" X="0" Y="0"/>
            </TransformGroup>
          </Image.RenderTransform>
        </Image>

        <TextBlock x:Name="PetFallbackText"
                   Text="CAT"
                   Foreground="#F8FAFC"
                   FontSize="18"
                   FontWeight="Bold"
                   HorizontalAlignment="Center"
                   VerticalAlignment="Center"
                   Visibility="Collapsed"/>

        <StackPanel x:Name="HoverTools"
                    Orientation="Vertical"
                    HorizontalAlignment="Right"
                    VerticalAlignment="Top"
                    Margin="0,18,0,0"
                    Visibility="Collapsed">
          <Border x:Name="QuickFoldBtn"
                  Width="20"
                  Height="20"
                  CornerRadius="10"
                  Background="#D91E293B"
                  BorderBrush="#8864748B"
                  BorderThickness="1"
                  Margin="0,0,0,4"
                  Cursor="Hand"
                  ToolTip="展开/收起近期会话列表">
            <TextBlock x:Name="QuickFoldText" Text="▾" Foreground="#E2E8F0" FontSize="10" FontWeight="Bold" HorizontalAlignment="Center" VerticalAlignment="Center"/>
          </Border>
          <Border x:Name="QuickRestoreBtn"
                  Width="20"
                  Height="20"
                  CornerRadius="10"
                  Background="#D91E293B"
                  BorderBrush="#8838BDF8"
                  BorderThickness="1"
                  Visibility="Collapsed"
                  Cursor="Hand"
                  ToolTip="恢复已隐藏的会话条">
            <TextBlock Text="↺" Foreground="#7DD3FC" FontSize="10.5" FontWeight="Bold" HorizontalAlignment="Center" VerticalAlignment="Center"/>
          </Border>
        </StackPanel>
      </Grid>

      <Grid x:Name="CatKeyboardDeck"
            Width="226"
            HorizontalAlignment="Center"
            VerticalAlignment="Top"
            Margin="0,81,0,0"
            Panel.ZIndex="2"
            Cursor="Hand"
            ToolTip="身手一体实时键盘：你敲哪个键，猫咪就伸爪敲哪个键（按住可拖动，右键可隐藏键盘）">
        <Grid.RenderTransform>
          <TransformGroup>
            <ScaleTransform ScaleX="1" ScaleY="0.89" CenterX="113" CenterY="44"/>
            <SkewTransform AngleX="-5" AngleY="0" CenterX="113" CenterY="44"/>
            <RotateTransform Angle="-2.2" CenterX="113" CenterY="44"/>
          </TransformGroup>
        </Grid.RenderTransform>
        <Border x:Name="KeyboardChassis"
                CornerRadius="10"
                Padding="6,6,6,6"
                Background="#F518202E"
                BorderBrush="#BB475569"
                BorderThickness="1.2,1.2,1.2,4.2">
          <Border.Effect>
            <DropShadowEffect BlurRadius="14" ShadowDepth="3" Opacity="0.38" Color="#000000"/>
          </Border.Effect>
          <StackPanel x:Name="KeyboardRows" Orientation="Vertical"/>
        </Border>

        <Border x:Name="KeyHudPill"
                Visibility="Collapsed"
                HorizontalAlignment="Right"
                VerticalAlignment="Top"
                Margin="0,-18,4,0"
                Padding="6,1.5,6,1.5"
                CornerRadius="7"
                Background="#F20F172A"
                BorderBrush="#CCF59E0B"
                BorderThickness="1"
                IsHitTestVisible="False">
          <TextBlock x:Name="KeyHudText"
                     Text=""
                     Foreground="#FDE68A"
                     FontSize="9.5"
                     FontWeight="Bold"
                     FontFamily="Consolas, Segoe UI"/>
        </Border>
      </Grid>

      <Canvas x:Name="ArmCanvas"
              Width="236"
              Height="170"
              HorizontalAlignment="Center"
              VerticalAlignment="Top"
              Panel.ZIndex="3"
              IsHitTestVisible="False"
              ClipToBounds="False">
        <Ellipse x:Name="LeftTapGlow"
                 Width="22"
                 Height="14"
                 Fill="#77FDE047"
                 Visibility="Collapsed"
                 Canvas.Left="62"
                 Canvas.Top="78"/>
        <Ellipse x:Name="RightTapGlow"
                 Width="22"
                 Height="14"
                 Fill="#77FDE047"
                 Visibility="Collapsed"
                 Canvas.Left="148"
                 Canvas.Top="78"/>

        <Path x:Name="KeyboardCatBody" Fill="#FFF6EBD7"/>
        <Path x:Name="KeyboardCatLeftFur"/>
        <Path x:Name="KeyboardCatRightFur"/>
        <Path x:Name="KeyboardCatOutline"
              Stroke="#FF4C3225"
              StrokeThickness="1.45"
              StrokeLineJoin="Round"/>
        <Image x:Name="KeyboardCatHead"
               Width="108"
               Height="108"
               RenderOptions.BitmapScalingMode="HighQuality"
               Canvas.Left="64"
               Visibility="Collapsed"/>

        <Path x:Name="LeftArmOutline"
              StrokeThickness="16.5"
              StrokeStartLineCap="Round"
              StrokeEndLineCap="Round"
              StrokeLineJoin="Round"/>
        <Path x:Name="LeftArmFill"
              StrokeThickness="12.8"
              StrokeStartLineCap="Round"
              StrokeEndLineCap="Round"
              StrokeLineJoin="Round"/>

        <Path x:Name="RightArmOutline"
              StrokeThickness="16.5"
              StrokeStartLineCap="Round"
              StrokeEndLineCap="Round"
              StrokeLineJoin="Round"/>
        <Path x:Name="RightArmFill"
              StrokeThickness="12.8"
              StrokeStartLineCap="Round"
              StrokeEndLineCap="Round"
              StrokeLineJoin="Round"/>

        <StackPanel x:Name="LeftPawPads"
                    Orientation="Horizontal"
                    Canvas.Left="84"
                    Canvas.Top="80">
          <Ellipse Width="2.8" Height="2.8" Fill="#F9A8D4" Margin="0.6,0"/>
          <Ellipse Width="3.3" Height="3.3" Fill="#F9A8D4" Margin="0.6,0"/>
          <Ellipse Width="2.8" Height="2.8" Fill="#F9A8D4" Margin="0.6,0"/>
        </StackPanel>

        <StackPanel x:Name="RightPawPads"
                    Orientation="Horizontal"
                    Canvas.Left="140"
                    Canvas.Top="80">
          <Ellipse Width="2.8" Height="2.8" Fill="#F9A8D4" Margin="0.6,0"/>
          <Ellipse Width="3.3" Height="3.3" Fill="#F9A8D4" Margin="0.6,0"/>
          <Ellipse Width="2.8" Height="2.8" Fill="#F9A8D4" Margin="0.6,0"/>
        </StackPanel>

        <TextBlock x:Name="LeftTapPuff"
                   Text="✦"
                   Foreground="#BAE6FD"
                   FontSize="10"
                   FontWeight="Bold"
                   Visibility="Collapsed"
                   Canvas.Left="54"
                   Canvas.Top="70"/>
        <TextBlock x:Name="RightTapPuff"
                   Text="✦"
                   Foreground="#FDE68A"
                   FontSize="10"
                   FontWeight="Bold"
                   Visibility="Collapsed"
                   Canvas.Left="168"
                   Canvas.Top="70"/>
        <TextBlock x:Name="TypingHeart"
                   Text="♥"
                   Foreground="#FB7185"
                   FontSize="11.5"
                   FontWeight="Bold"
                   Visibility="Collapsed"
                   Canvas.Left="168"
                   Canvas.Top="36"/>
      </Canvas>
    </Grid>

    <StackPanel x:Name="SessionsPanel" Orientation="Vertical" HorizontalAlignment="Center"/>
  </StackPanel>
</Window>
"@

$reader = [System.Xml.XmlReader]::Create([System.IO.StringReader]::new($xaml))
$win = [System.Windows.Markup.XamlReader]::Load($reader)
$rootStack = $win.FindName('RootStack')
$bubbleBorder = $win.FindName('BubbleBorder')
$bubbleText = $win.FindName('BubbleText')
$petStage = $win.FindName('PetStage')
$petHeroGrid = $win.FindName('PetHeroGrid')
$menuKeyboardBtn = $win.FindName('MenuKeyboardBtn')
$menuCollapseBtn = $win.FindName('MenuCollapseBtn')
$menuRestoreBtn = $win.FindName('MenuRestoreBtn')
$menuClosePetBtn = $win.FindName('MenuClosePetBtn')
$moodHalo = $win.FindName('MoodHalo')
$petImage = $win.FindName('PetImage')
$petScaleTransform = $win.FindName('PetScaleTransform')
$petRotateTransform = $win.FindName('PetRotateTransform')
$petBobTransform = $win.FindName('PetBobTransform')
$petFallbackText = $win.FindName('PetFallbackText')
$hoverTools = $win.FindName('HoverTools')
$quickFoldBtn = $win.FindName('QuickFoldBtn')
$quickFoldText = $win.FindName('QuickFoldText')
$quickRestoreBtn = $win.FindName('QuickRestoreBtn')
$catKeyboardDeck = $win.FindName('CatKeyboardDeck')
$keyboardRows = $win.FindName('KeyboardRows')
$keyHudPill = $win.FindName('KeyHudPill')
$keyHudText = $win.FindName('KeyHudText')
$armCanvas = $win.FindName('ArmCanvas')
$leftTapGlow = $win.FindName('LeftTapGlow')
$rightTapGlow = $win.FindName('RightTapGlow')
$keyboardCatBody = $win.FindName('KeyboardCatBody')
$keyboardCatLeftFur = $win.FindName('KeyboardCatLeftFur')
$keyboardCatRightFur = $win.FindName('KeyboardCatRightFur')
$keyboardCatOutline = $win.FindName('KeyboardCatOutline')
$keyboardCatHead = $win.FindName('KeyboardCatHead')
$keyboardCatHead.RenderTransform = $petImage.RenderTransform
# 所有内置表情都沿同一条下颌曲线取脸和项圈。尾巴单独留在键盘下方。
$keyboardCatHead.Clip = [System.Windows.Media.Geometry]::Parse('M0,0 H108 V70 H72 Q68,71.5 63,73.5 H58.5 L57.5,77 H50.5 L49.5,73.5 H45 Q40,72 36,70 H0 Z')
$keyboardCatTailClip = [System.Windows.Media.Geometry]::Parse('M108,60 H78 L75,77 L75,108 H108 Z')
$leftArmOutline = $win.FindName('LeftArmOutline')
$leftArmFill = $win.FindName('LeftArmFill')
$rightArmOutline = $win.FindName('RightArmOutline')
$rightArmFill = $win.FindName('RightArmFill')
$leftPawPads = $win.FindName('LeftPawPads')
$rightPawPads = $win.FindName('RightPawPads')
$leftTapPuff = $win.FindName('LeftTapPuff')
$rightTapPuff = $win.FindName('RightTapPuff')
$typingHeart = $win.FindName('TypingHeart')
$sessionsPanel = $win.FindName('SessionsPanel')

$vLeft = [System.Windows.SystemParameters]::VirtualScreenLeft
$vTop = [System.Windows.SystemParameters]::VirtualScreenTop
$vWidth = [System.Windows.SystemParameters]::VirtualScreenWidth
$vHeight = [System.Windows.SystemParameters]::VirtualScreenHeight
$workArea = [System.Windows.SystemParameters]::WorkArea

if ($InitX -gt -90000 -and $InitY -gt -90000) {
  $win.Left = [Math]::Max($vLeft, [Math]::Min($vLeft + $vWidth - 180, $InitX))
  $win.Top = [Math]::Max($vTop, [Math]::Min($vTop + $vHeight - 110, $InitY))
} else {
  $win.Left = [Math]::Max($workArea.Left + 24, $workArea.Right - 360)
  $win.Top = [Math]::Max($workArea.Top + 20, $workArea.Bottom - 250)
}

$baseUrl = "http://127.0.0.1:$ControlPort"

function Get-ScreenCursor {
  $pt = New-Object CrWinFocus+POINT
  [void][CrWinFocus]::GetCursorPos([ref]$pt)
  $src = [System.Windows.PresentationSource]::FromVisual($win)
  if ($src -and $src.CompositionTarget) {
    $m = $src.CompositionTarget.TransformFromDevice
    return $m.Transform((New-Object System.Windows.Point($pt.X, $pt.Y)))
  }
  return New-Object System.Windows.Point($pt.X, $pt.Y)
}

function Focus-AntigravityWindow {
  try {
    $procs = [System.Diagnostics.Process]::GetProcesses() | Where-Object { $_.ProcessName -match 'Antigravity' -and $_.MainWindowHandle -ne [IntPtr]::Zero }
    foreach ($p in $procs) {
      [CrWinFocus]::FocusHandle($p.MainWindowHandle)
      break
    }
  } catch {}
}

function Invoke-Api([string]$Method, [string]$Path, [string]$Body = '') {
  try {
    $req = [System.Net.HttpWebRequest]::Create("$baseUrl$Path")
    $req.Method = $Method
    $req.Timeout = 1800
    $req.Headers['Authorization'] = "Bearer $ControlToken"
    if ($Method -eq 'POST') {
      $req.ContentType = 'application/json; charset=utf-8'
      $bytes = [System.Text.Encoding]::UTF8.GetBytes($Body)
      $req.ContentLength = $bytes.Length
      $stream = $req.GetRequestStream()
      $stream.Write($bytes, 0, $bytes.Length)
      $stream.Close()
    }
    $resp = $req.GetResponse()
    $sr = New-Object System.IO.StreamReader($resp.GetResponseStream(), [System.Text.Encoding]::UTF8)
    $text = $sr.ReadToEnd()
    $sr.Close()
    $resp.Close()
    return $text
  } catch {
    return $null
  }
}

$brushConv = New-Object System.Windows.Media.BrushConverter
function Set-Brush($el, [string]$prop, [string]$hex) {
  try {
    $b = $brushConv.ConvertFromString($hex)
    $el.$prop = $b
  } catch {}
}

# 统一丝滑指针交互（>5px 平滑拖拽窗口，<=5px 精准轻点响应，零吞点击）
$script:dragOwner = $null
$script:dragStartCursor = New-Object System.Windows.Point(0, 0)
$script:dragStartWin = New-Object System.Windows.Point(0, 0)
$script:isDragging = $false
$script:dragKind = ''
$script:dragSlot = $null
$script:peekRecent = $false
$script:peekUntil = [DateTime]::MinValue
$script:cachedAutoSessions = @()
$script:cachedRecentSessions = @()
$script:petHovered = $false
$script:lastClickAt = [DateTime]::MinValue

function Begin-SmoothPointer($el, [string]$kind, $slotRef) {
  $script:dragOwner = $el
  $script:dragKind = $kind
  $script:dragSlot = $slotRef
  $script:isDragging = $false
  $script:dragStartCursor = Get-ScreenCursor
  $script:dragStartWin = New-Object System.Windows.Point($win.Left, $win.Top)
  [void]$el.CaptureMouse()
}

function Move-SmoothPointer {
  if (-not $script:dragOwner) { return }
  $cur = Get-ScreenCursor
  $dx = $cur.X - $script:dragStartCursor.X
  $dy = $cur.Y - $script:dragStartCursor.Y
  if (-not $script:isDragging -and ([Math]::Abs($dx) + [Math]::Abs($dy)) -gt 5) {
    $script:isDragging = $true
  }
  if ($script:isDragging) {
    $win.Left = $script:dragStartWin.X + $dx
    $win.Top = $script:dragStartWin.Y + $dy
  }
}

function End-SmoothPointer {
  if (-not $script:dragOwner) { return }
  $owner = $script:dragOwner
  $wasDrag = $script:isDragging
  $kind = $script:dragKind
  $slotRef = $script:dragSlot
  $script:dragOwner = $null
  $script:isDragging = $false
  $script:dragKind = ''
  $script:dragSlot = $null
  try { $owner.ReleaseMouseCapture() } catch {}

  if ($wasDrag) {
    $moveJson = @{ action = 'move'; x = [int][Math]::Round($win.Left); y = [int][Math]::Round($win.Top) } | ConvertTo-Json -Compress
    Invoke-Api 'POST' '/desktop-bar-action' $moveJson | Out-Null
    return
  }

  if ($kind -eq 'pet') {
    $now = [DateTime]::UtcNow
    if (($now - $script:lastClickAt).TotalMilliseconds -lt 340) {
      $script:lastClickAt = [DateTime]::MinValue
      Focus-AntigravityWindow
      Show-Bubble '已为你唤起 Antigravity 窗口~' 2.8
      return
    }
    $script:lastClickAt = $now
    Trigger-PetLove $true
  } elseif ($kind -eq 'slot' -and $slotRef -and $slotRef.cid) {
    Focus-AntigravityWindow
    $openJson = @{ action = 'open-session'; cid = $slotRef.cid } | ConvertTo-Json -Compress
    Invoke-Api 'POST' '/desktop-bar-action' $openJson | Out-Null
    if ($script:peekRecent) {
      $script:peekRecent = $false
      $quickFoldText.Text = '▾'
      Render-SessionSlots
    }
  }
}

# 构建 60% 迷你机械键盘（5 行标准 QWERTY，与用户键盘实时联动高亮 + 左右猫爪精准拍击）
$script:keyboardVisible = $true
$script:keyCapMap = @{}
$script:vkPollList = New-Object System.Collections.ArrayList
$script:vkAliases = @{
  0x1B = @{ target = 0xC0; hud = 'Esc' }
  0x2E = @{ target = 0x08; hud = 'Del' }
  0xA3 = @{ target = 0xA2; hud = 'Ctrl' }
  0x5C = @{ target = 0x5B; hud = 'Win' }
  0x60 = @{ target = 0x30; hud = '0' }
  0x61 = @{ target = 0x31; hud = '1' }
  0x62 = @{ target = 0x32; hud = '2' }
  0x63 = @{ target = 0x33; hud = '3' }
  0x64 = @{ target = 0x34; hud = '4' }
  0x65 = @{ target = 0x35; hud = '5' }
  0x66 = @{ target = 0x36; hud = '6' }
  0x67 = @{ target = 0x37; hud = '7' }
  0x68 = @{ target = 0x38; hud = '8' }
  0x69 = @{ target = 0x39; hud = '9' }
}
$script:keyRowsSpec = @(
  @(
    @{ vk = 0xC0; lbl = '~'; w = 1.0; hud = '~' },
    @{ vk = 0x31; lbl = '1'; w = 1.0 }, @{ vk = 0x32; lbl = '2'; w = 1.0 }, @{ vk = 0x33; lbl = '3'; w = 1.0 },
    @{ vk = 0x34; lbl = '4'; w = 1.0 }, @{ vk = 0x35; lbl = '5'; w = 1.0 }, @{ vk = 0x36; lbl = '6'; w = 1.0 },
    @{ vk = 0x37; lbl = '7'; w = 1.0 }, @{ vk = 0x38; lbl = '8'; w = 1.0 }, @{ vk = 0x39; lbl = '9'; w = 1.0 },
    @{ vk = 0x30; lbl = '0'; w = 1.0 }, @{ vk = 0xBD; lbl = '-'; w = 1.0 }, @{ vk = 0xBB; lbl = '='; w = 1.0 },
    @{ vk = 0x08; lbl = '⌫'; w = 2.0; hud = 'Back' }
  ),
  @(
    @{ vk = 0x09; lbl = 'Tab'; w = 1.5; hud = 'Tab' },
    @{ vk = 0x51; lbl = 'Q'; w = 1.0 }, @{ vk = 0x57; lbl = 'W'; w = 1.0 }, @{ vk = 0x45; lbl = 'E'; w = 1.0 },
    @{ vk = 0x52; lbl = 'R'; w = 1.0 }, @{ vk = 0x54; lbl = 'T'; w = 1.0 }, @{ vk = 0x59; lbl = 'Y'; w = 1.0 },
    @{ vk = 0x55; lbl = 'U'; w = 1.0 }, @{ vk = 0x49; lbl = 'I'; w = 1.0 }, @{ vk = 0x4F; lbl = 'O'; w = 1.0 },
    @{ vk = 0x50; lbl = 'P'; w = 1.0 }, @{ vk = 0xDB; lbl = '['; w = 1.0 }, @{ vk = 0xDD; lbl = ']'; w = 1.0 },
    @{ vk = 0xDC; lbl = '\'; w = 1.5 }
  ),
  @(
    @{ vk = 0x14; lbl = 'Cap'; w = 1.8; hud = 'Caps' },
    @{ vk = 0x41; lbl = 'A'; w = 1.0 }, @{ vk = 0x53; lbl = 'S'; w = 1.0 }, @{ vk = 0x44; lbl = 'D'; w = 1.0 },
    @{ vk = 0x46; lbl = 'F'; w = 1.0 }, @{ vk = 0x47; lbl = 'G'; w = 1.0 }, @{ vk = 0x48; lbl = 'H'; w = 1.0 },
    @{ vk = 0x4A; lbl = 'J'; w = 1.0 }, @{ vk = 0x4B; lbl = 'K'; w = 1.0 }, @{ vk = 0x4C; lbl = 'L'; w = 1.0 },
    @{ vk = 0xBA; lbl = ';'; w = 1.0 }, @{ vk = 0xDE; lbl = "'"; w = 1.0 },
    @{ vk = 0x0D; lbl = '↵'; w = 2.2; hud = 'Enter' }
  ),
  @(
    @{ vk = 0xA0; lbl = '⇧'; w = 2.25; hud = 'Shift' },
    @{ vk = 0x5A; lbl = 'Z'; w = 1.0 }, @{ vk = 0x58; lbl = 'X'; w = 1.0 }, @{ vk = 0x43; lbl = 'C'; w = 1.0 },
    @{ vk = 0x56; lbl = 'V'; w = 1.0 }, @{ vk = 0x42; lbl = 'B'; w = 1.0 }, @{ vk = 0x4E; lbl = 'N'; w = 1.0 },
    @{ vk = 0x4D; lbl = 'M'; w = 1.0 }, @{ vk = 0xBC; lbl = ','; w = 1.0 }, @{ vk = 0xBE; lbl = '.'; w = 1.0 },
    @{ vk = 0xBF; lbl = '/'; w = 1.0 },
    @{ vk = 0xA1; lbl = '⇧'; w = 2.75; hud = 'Shift' }
  ),
  @(
    @{ vk = 0xA2; lbl = 'Ctrl'; w = 1.5; hud = 'Ctrl' },
    @{ vk = 0x5B; lbl = 'Win'; w = 1.2; hud = 'Win' },
    @{ vk = 0xA4; lbl = 'Alt'; w = 1.3; hud = 'Alt' },
    @{ vk = 0x20; lbl = 'Space'; w = 5.6; hud = 'Space'; hand = 'B' },
    @{ vk = 0xA5; lbl = 'Alt'; w = 1.4; hud = 'Alt' },
    @{ vk = 0x25; lbl = '←'; w = 1.0; hud = '←' },
    @{ vk = 0x28; lbl = '↓'; w = 1.0; hud = '↓' },
    @{ vk = 0x26; lbl = '↑'; w = 1.0; hud = '↑' },
    @{ vk = 0x27; lbl = '→'; w = 1.0; hud = '→' }
  )
)

$brushKeyIdleBg = $brushConv.ConvertFromString('#FF283142')
$brushKeyIdleBd = $brushConv.ConvertFromString('#FF475569')
$brushKeyIdleFg = $brushConv.ConvertFromString('#FFCBD5E1')
$brushKeyAltBg = $brushConv.ConvertFromString('#FF1E4E68')
$brushKeyAltBd = $brushConv.ConvertFromString('#FF38BDF8')
$brushKeyAltFg = $brushConv.ConvertFromString('#FFBAE6FD')
$brushKeyLitBg = $brushConv.ConvertFromString('#FFFDE047')
$brushKeyLitBd = $brushConv.ConvertFromString('#FFF59E0B')
$brushKeyActiveFg = $brushConv.ConvertFromString('#FF1E1B18')

for ($ri = 0; $ri -lt $script:keyRowsSpec.Count; $ri++) {
  $rowSpec = $script:keyRowsSpec[$ri]
  $rowGrid = New-Object System.Windows.Controls.Grid
  $rowGrid.Height = 14.5
  $rowGrid.Margin = New-Object System.Windows.Thickness(0, 0.5, 0, 0.5)
  $starCursor = 0.0
  for ($ci = 0; $ci -lt $rowSpec.Count; $ci++) {
    $spec = $rowSpec[$ci]
    $colDef = New-Object System.Windows.Controls.ColumnDefinition
    $colDef.Width = New-Object System.Windows.GridLength([double]$spec.w, [System.Windows.GridUnitType]::Star)
    [void]$rowGrid.ColumnDefinitions.Add($colDef)

    $vkInt = [int]$spec.vk
    $isAltAccent = ($vkInt -eq 0xA4 -or $vkInt -eq 0xA5)
    $kBorder = New-Object System.Windows.Controls.Border
    $kBorder.CornerRadius = New-Object System.Windows.CornerRadius(2.8)
    $kBorder.Margin = New-Object System.Windows.Thickness(0.8, 0.4, 0.8, 0.4)
    $kBorder.Background = if ($isAltAccent) { $brushKeyAltBg } else { $brushKeyIdleBg }
    $kBorder.BorderBrush = if ($isAltAccent) { $brushKeyAltBd } else { $brushKeyIdleBd }
    $kBorder.BorderThickness = New-Object System.Windows.Thickness(0.75)
    $kTrans = New-Object System.Windows.Media.TranslateTransform(0, 0)
    $kBorder.RenderTransform = $kTrans

    $kText = New-Object System.Windows.Controls.TextBlock
    $kText.Text = [string]$spec.lbl
    $kText.Foreground = if ($isAltAccent) { $brushKeyAltFg } else { $brushKeyIdleFg }
    $kText.FontSize = if (([string]$spec.lbl).Length -gt 2) { 6.0 } else { 7.0 }
    $kText.FontWeight = [System.Windows.FontWeights]::SemiBold
    $kText.FontFamily = New-Object System.Windows.Media.FontFamily('Segoe UI, Consolas')
    $kText.HorizontalAlignment = [System.Windows.HorizontalAlignment]::Center
    $kText.VerticalAlignment = [System.Windows.VerticalAlignment]::Center
    $kBorder.Child = $kText
    [System.Windows.Controls.Grid]::SetColumn($kBorder, $ci)
    [void]$rowGrid.Children.Add($kBorder)

    $centerStar = $starCursor + ([double]$spec.w * 0.5)
    $starCursor += [double]$spec.w
    # 按与 CatKeyboardDeck 完全一致的 3D 俯视微倾矩阵映射键帽中心到 ArmCanvas (236x170)
    $lx = (6.0 + ($centerStar / 15.0) * 214.0) - 113.0
    $ly = (6.0 + ($ri * 15.5) + 7.2) - 44.0
    $y1 = $ly * 0.89
    $x2 = $lx + ($y1 * -0.08748866)
    $y2 = $y1
    $x3 = ($x2 * 0.9992629) - ($y2 * -0.0383878)
    $y3 = ($x2 * -0.0383878) + ($y2 * 0.9992629)
    $xPx = 5.0 + 113.0 + $x3
    $yPx = 81.0 + 44.0 + $y3
    $hand = if ($spec.hand) { [string]$spec.hand } elseif ($centerStar -lt 7.25) { 'L' } else { 'R' }
    $hudLbl = if ($spec.hud) { [string]$spec.hud } else { [string]$spec.lbl }
    $script:keyCapMap[$vkInt] = @{
      vk = $vkInt
      border = $kBorder
      text = $kText
      trans = $kTrans
      x = $xPx
      y = $yPx
      hand = $hand
      hud = $hudLbl
      isAlt = $isAltAccent
      lit = $false
      holdUntil = [DateTime]::MinValue
    }
    [void]$script:vkPollList.Add($vkInt)
  }
  [void]$keyboardRows.Children.Add($rowGrid)
}
foreach ($ak in $script:vkAliases.Keys) {
  [void]$script:vkPollList.Add([int]$ak)
}
[int[]]$script:vkPollArray = [int[]]$script:vkPollList.ToArray([int])

# 自然趴在键盘上时，两只爪尖都位于键盘上沿。
$script:leftRestX = 89.0
$script:leftRestY = 88.5
$script:rightRestX = 147.0
$script:rightRestY = 86.0
$script:leftPawCurX = $script:leftRestX
$script:leftPawCurY = $script:leftRestY
$script:rightPawCurX = $script:rightRestX
$script:rightPawCurY = $script:rightRestY
$script:leftPawUntil = [DateTime]::MinValue
$script:rightPawUntil = [DateTime]::MinValue
$script:leftPawTargetX = $script:leftRestX
$script:leftPawTargetY = $script:leftRestY
$script:rightPawTargetX = $script:rightRestX
$script:rightPawTargetY = $script:rightRestY
$script:spaceAltHand = 0
$script:keyHudUntil = [DateTime]::MinValue
$script:lastTypePulseAt = [DateTime]::MinValue
$script:lastTypeSide = 0
$script:typingCombo = 0
$script:typingHeartUntil = [DateTime]::MinValue
$script:bodyTiltCur = 0.0
$script:bodyBobCur = 0.0
$script:drawKeyboardCat = $false

# 从胸口沿肩部弯向键帽，使前腿在不同伸展方向下都从胸口自然伸出。
function Set-ConnectedArmPath($outlinePath, $fillPath, $shoulder, $shoulderLower, [double]$ex, [double]$ey, [int]$side) {
  $dx = $ex - $shoulder.X
  $dy = $ey - $shoulder.Y
  $reach = [Math]::Sqrt($dx * $dx + $dy * $dy)
  $stretchT = [Math]::Max(0.0, [Math]::Min(1.0, ($reach - 15.0) / 52.0))

  # 这两个控制点分别决定肩部的出腿方向和前腿弯向键帽的弧度。
  $fig = New-Object System.Windows.Media.PathFigure
  $fig.StartPoint = $shoulder
  $seg = [System.Windows.Media.BezierSegment]::new(
    $shoulderLower,
    [System.Windows.Point]::new($shoulder.X + ($dx * 0.65) + ($side * (2.0 + $stretchT * 12.0)), $shoulder.Y + ($dy * 0.50)),
    [System.Windows.Point]::new($ex, $ey),
    $true
  )
  [void]$fig.Segments.Add($seg)
  $geo = New-Object System.Windows.Media.PathGeometry
  [void]$geo.Figures.Add($fig)
  $outlinePath.Data = $geo
  $fillPath.Data = $geo

  # 描边从胸口边缘渐入，肩头的奶油色沿前腿逐步过渡到深色爪尖。
  $shoulderFade = [Math]::Min(0.50, 5.0 / [Math]::Max(1.0, $reach))
  $outline = [System.Windows.Media.LinearGradientBrush]::new()
  $outline.MappingMode = 'Absolute'
  $outline.StartPoint = $fig.StartPoint
  $outline.EndPoint = $seg.Point3
  $outline.GradientStops.Add([System.Windows.Media.GradientStop]::new([System.Windows.Media.Color]::FromArgb(0, 58, 36, 25), $shoulderFade))
  $outline.GradientStops.Add([System.Windows.Media.GradientStop]::new([System.Windows.Media.Color]::FromRgb(58, 36, 25), $shoulderFade * 1.8))
  $outline.Freeze()
  $outlinePath.Stroke = $outline

  $fill = $outline.Clone()
  $fill.GradientStops.Clear()
  $fill.GradientStops.Add([System.Windows.Media.GradientStop]::new([System.Windows.Media.Color]::FromRgb(246, 235, 215), $shoulderFade * 0.85))
  $fill.GradientStops.Add([System.Windows.Media.GradientStop]::new([System.Windows.Media.Color]::FromRgb(166, 121, 92), 0.60))
  $fill.GradientStops.Add([System.Windows.Media.GradientStop]::new([System.Windows.Media.Color]::FromRgb(74, 49, 37), 1.0))
  $fill.Freeze()
  $fillPath.Stroke = $fill

  # 沿猫身向下显出前腿，圆形起笔藏在胸口内，不会压住下巴和项圈。
  $rootMask = [System.Windows.Media.LinearGradientBrush]::new()
  $rootMask.MappingMode = 'Absolute'
  $rootMask.StartPoint = $shoulder
  $rootMask.EndPoint = $shoulderLower
  $rootMask.GradientStops.Add([System.Windows.Media.GradientStop]::new([System.Windows.Media.Colors]::Transparent, 0.0))
  $rootMask.GradientStops.Add([System.Windows.Media.GradientStop]::new([System.Windows.Media.Colors]::White, 1.0))
  $rootMask.Freeze()
  $outlinePath.OpacityMask = $rootMask
  $fillPath.OpacityMask = $rootMask
}

# 从肩部、掌心和键帽方向计算前腿的内外两条曲线，爪尖以半圆连接。
function Get-KeyboardCatForeleg($imageToHero, [double]$pawX, [double]$pawY, [int]$side) {
  $outer = $imageToHero.Transform([System.Windows.Point]::new(54 + $side * 16.2, 68.0))
  $inner = $imageToHero.Transform([System.Windows.Point]::new(54 + $side * 11.0, 84.0))
  $outerBend = $imageToHero.Transform([System.Windows.Point]::new(54 + $side * 20.8, 74.0))
  $innerBend = $imageToHero.Transform([System.Windows.Point]::new(54 + $side * 14.0, 84.0))
  $dx = $pawX - ($outer.X + $inner.X) * 0.5
  $dy = $pawY - ($outer.Y + $inner.Y) * 0.5
  $reach = [Math]::Sqrt($dx * $dx + $dy * $dy)

  # 尽量朝下落爪，远键才逐渐向身体外侧伸展。
  $directionX = $dx * 0.60
  $directionY = [Math]::Max(6.0, $dy + 3.0)
  $directionLength = [Math]::Sqrt($directionX * $directionX + $directionY * $directionY)
  $tx = $directionX / $directionLength
  $ty = $directionY / $directionLength
  $pawRadius = 6.25
  $nx = $side * $ty * $pawRadius
  $ny = -$side * $tx * $pawRadius
  $bend = [Math]::Min(27.0, [Math]::Max(3.0, $reach * 0.36))

  return @{
    outer = $outer
    inner = $inner
    outerBend = $outerBend
    innerBend = $innerBend
    pawOuter = [System.Windows.Point]::new($pawX + $nx, $pawY + $ny)
    pawInner = [System.Windows.Point]::new($pawX - $nx, $pawY - $ny)
    pawOuterBend = [System.Windows.Point]::new($pawX + $nx - $tx * $bend, $pawY + $ny - $ty * $bend)
    pawInnerBend = [System.Windows.Point]::new($pawX - $nx - $tx * $bend, $pawY - $ny - $ty * $bend)
    pawSize = [System.Windows.Size]::new($pawRadius, $pawRadius)
    reach = $reach
  }
}

# 用同一条闭合曲线画出胸口和前腿，两侧的线条连续经过肩膀和爪尖。
function Update-KeyboardCatBody($imageToHero) {
  $left = Get-KeyboardCatForeleg $imageToHero $script:leftPawCurX $script:leftPawCurY -1
  $right = Get-KeyboardCatForeleg $imageToHero $script:rightPawCurX $script:rightPawCurY 1
  $shape = [System.Windows.Media.StreamGeometry]::new()
  $pen = $shape.Open()
  $pen.BeginFigure($left.outer, $true, $true)
  $pen.BezierTo($left.outerBend, $left.pawOuterBend, $left.pawOuter, $true, $true)
  $pen.ArcTo($left.pawInner, $left.pawSize, 0, $false, 'Counterclockwise', $true, $true)
  $pen.BezierTo($left.pawInnerBend, $left.innerBend, $left.inner, $true, $true)

  # 胸口沿前腿的切线逐渐收圆，中央轻搭在键盘上沿。
  $bellyLeft = $imageToHero.Transform([System.Windows.Point]::new(46.5, 84.0))
  $bellyCenterLeft = $imageToHero.Transform([System.Windows.Point]::new(49.0, 86.5))
  $bellyCenter = $imageToHero.Transform([System.Windows.Point]::new(54.0, 86.5))
  $bellyCenterRight = $imageToHero.Transform([System.Windows.Point]::new(59.0, 86.5))
  $bellyRight = $imageToHero.Transform([System.Windows.Point]::new(61.5, 84.0))
  $pen.BezierTo($bellyLeft, $bellyCenterLeft, $bellyCenter, $true, $true)
  $pen.BezierTo($bellyCenterRight, $bellyRight, $right.inner, $true, $true)
  $pen.BezierTo($right.innerBend, $right.pawInnerBend, $right.pawInner, $true, $true)
  $pen.ArcTo($right.pawOuter, $right.pawSize, 0, $false, 'Counterclockwise', $true, $true)
  $pen.BezierTo($right.pawOuterBend, $right.outerBend, $right.outer, $true, $true)

  # 上缘藏在下巴后面，脸和项圈盖在曲线上方。
  $neckRight = $imageToHero.Transform([System.Windows.Point]::new(66.0, 62.0))
  $neckLeft = $imageToHero.Transform([System.Windows.Point]::new(42.0, 62.0))
  $pen.BezierTo($neckRight, $neckLeft, $left.outer, $true, $true)
  $pen.Close()
  $shape.Freeze()
  $keyboardCatBody.Data = $shape
  $keyboardCatOutline.Data = $shape

  # 每只爪从掌心向肩头过渡，渐变和底色共用整个轮廓。
  foreach ($side in @(
    @{ path = $keyboardCatLeftFur; x = $script:leftPawCurX; y = $script:leftPawCurY; reach = $left.reach },
    @{ path = $keyboardCatRightFur; x = $script:rightPawCurX; y = $script:rightPawCurY; reach = $right.reach }
  )) {
    $fur = [System.Windows.Media.RadialGradientBrush]::new()
    $fur.MappingMode = 'Absolute'
    $fur.Center = [System.Windows.Point]::new($side.x, $side.y)
    $fur.GradientOrigin = $fur.Center
    $fur.RadiusX = $fur.RadiusY = [Math]::Max(15.0, $side.reach * 0.86)
    $fur.GradientStops.Add([System.Windows.Media.GradientStop]::new([System.Windows.Media.Color]::FromRgb(84, 55, 42), 0.12))
    $fur.GradientStops.Add([System.Windows.Media.GradientStop]::new([System.Windows.Media.Color]::FromArgb(210, 141, 96, 70), 0.48))
    $fur.GradientStops.Add([System.Windows.Media.GradientStop]::new([System.Windows.Media.Color]::FromArgb(0, 195, 152, 116), 1.0))
    $fur.Freeze()
    $side.path.Data = $shape
    $side.path.Fill = $fur
  }
}

# 同步猫身变换后，将图片上的肩点换算为画布坐标，键帽坐标仍固定在键盘上。
function Update-CatKeyboardPose {
  $squash = if ($script:keyboardVisible -and $script:bodyBobCur -gt 0.3) { ($script:bodyBobCur / 2.6) * 0.035 } else { 0.0 }
  $hoverScale = if ($script:dragOwner -eq $petStage -and -not $script:isDragging) { 0.95 } elseif ($script:petHovered) { 1.04 } else { 1.0 }
  $petScaleTransform.ScaleX = $hoverScale * (1.0 + $squash)
  $petScaleTransform.ScaleY = $hoverScale * (1.0 - $squash)
  $petBobTransform.Y = if ($script:keyboardVisible) { $script:bodyBobCur } else { 0.0 }
  $petRotateTransform.Angle = if ($script:keyboardVisible) { $script:bodyTiltCur } else { 0.0 }
  if (-not $script:keyboardVisible -or $petImage.ActualWidth -le 0) { return }

  $imageToHero = $petImage.TransformToAncestor($petHeroGrid)
  if ($script:drawKeyboardCat) {
    Update-KeyboardCatBody $imageToHero
    return
  }
  $leftShoulder = $imageToHero.Transform([System.Windows.Point]::new(42.0, 72.0))
  $rightShoulder = $imageToHero.Transform([System.Windows.Point]::new(66.0, 72.0))
  $leftShoulderLower = $imageToHero.Transform([System.Windows.Point]::new(41.0, 80.0))
  $rightShoulderLower = $imageToHero.Transform([System.Windows.Point]::new(67.0, 80.0))
  Set-ConnectedArmPath $leftArmOutline $leftArmFill $leftShoulder $leftShoulderLower $script:leftPawCurX $script:leftPawCurY -1
  Set-ConnectedArmPath $rightArmOutline $rightArmFill $rightShoulder $rightShoulderLower $script:rightPawCurX $script:rightPawCurY 1
}

# 更新键帽亮起、爪尖目标和每次按键的特效。
function Update-CatKeyboard {
  if (-not $script:keyboardVisible) { return }
  $now = [DateTime]::UtcNow
  $states = [CrWinFocus]::PollKeyStates($script:vkPollArray)
  $pressedHud = ''

  for ($i = 0; $i -lt $script:vkPollArray.Length; $i++) {
    $st = $states[$i]
    if ($st -eq 0) { continue }
    $rawVk = $script:vkPollArray[$i]
    $targetVk = $rawVk
    $overrideHud = ''
    if ($script:vkAliases.ContainsKey($rawVk)) {
      $targetVk = [int]$script:vkAliases[$rawVk].target
      $overrideHud = [string]$script:vkAliases[$rawVk].hud
    }
    $cap = $script:keyCapMap[$targetVk]
    if (-not $cap) { continue }
    $cap.holdUntil = $now.AddMilliseconds(115)
    $isNewTap = (($st -band 2) -ne 0) -or (-not $cap.lit)
    if ($isNewTap) {
      $pressedHud = if ($overrideHud) { $overrideHud } else { [string]$cap.hud }
      $hand = [string]$cap.hand
      if ($hand -eq 'B') {
        $script:spaceAltHand = 1 - $script:spaceAltHand
        $hand = if ($script:spaceAltHand -eq 0) { 'L' } else { 'R' }
      }
      if ($hand -eq 'L') {
        $script:leftPawTargetX = [double]$cap.x
        $script:leftPawTargetY = [double]$cap.y
        $script:leftPawUntil = $now.AddMilliseconds(155)
        $script:lastTypeSide = -1
      } else {
        $script:rightPawTargetX = [double]$cap.x
        $script:rightPawTargetY = [double]$cap.y
        $script:rightPawUntil = $now.AddMilliseconds(155)
        $script:lastTypeSide = 1
      }
      if (($now - $script:lastTypePulseAt).TotalMilliseconds -lt 1200) {
        $script:typingCombo++
      } else {
        $script:typingCombo = 1
      }
      $script:lastTypePulseAt = $now
      if ($script:typingCombo -ge 3) {
        $script:typingHeartUntil = $now.AddMilliseconds(700)
      }
      if ($script:typingCombo -gt 0 -and ($script:typingCombo % 14) -eq 0 -and -not $script:isThinking) {
        $script:transientMood = 'love'
        $script:transientUntil = $now.AddMilliseconds(900)
      }
    }
  }

  foreach ($cap in $script:keyCapMap.Values) {
    $shouldLit = ($now -lt $cap.holdUntil)
    if ($shouldLit -ne $cap.lit) {
      $cap.lit = $shouldLit
      if ($shouldLit) {
        $cap.border.Background = $brushKeyLitBg
        $cap.border.BorderBrush = $brushKeyLitBd
        $cap.text.Foreground = $brushKeyActiveFg
        $cap.trans.Y = 1.4
      } else {
        $cap.border.Background = if ($cap.isAlt) { $brushKeyAltBg } else { $brushKeyIdleBg }
        $cap.border.BorderBrush = if ($cap.isAlt) { $brushKeyAltBd } else { $brushKeyIdleBd }
        $cap.text.Foreground = if ($cap.isAlt) { $brushKeyAltFg } else { $brushKeyIdleFg }
        $cap.trans.Y = 0.0
      }
    }
  }

  if ($pressedHud) {
    $keyHudText.Text = $pressedHud
    $keyHudPill.Visibility = 'Visible'
    $script:keyHudUntil = $now.AddMilliseconds(550)
  } elseif ($keyHudPill.Visibility -eq 'Visible' -and $now -gt $script:keyHudUntil) {
    $keyHudPill.Visibility = 'Collapsed'
  }

  $lActive = ($now -lt $script:leftPawUntil)
  $rActive = ($now -lt $script:rightPawUntil)
  $lGoalX = if ($lActive) { $script:leftPawTargetX } else { $script:leftRestX }
  $lGoalY = if ($lActive) { $script:leftPawTargetY } else { $script:leftRestY }
  $rGoalX = if ($rActive) { $script:rightPawTargetX } else { $script:rightRestX }
  $rGoalY = if ($rActive) { $script:rightPawTargetY } else { $script:rightRestY }

  $script:leftPawCurX += ($lGoalX - $script:leftPawCurX) * 0.56
  $script:leftPawCurY += ($lGoalY - $script:leftPawCurY) * 0.56
  $script:rightPawCurX += ($rGoalX - $script:rightPawCurX) * 0.56
  $script:rightPawCurY += ($rGoalY - $script:rightPawCurY) * 0.56

  # 全身联动：歪头角度 + Q弹下压与猫臂肩部坐标同步
  $typingAgeMs = ($now - $script:lastTypePulseAt).TotalMilliseconds
  $typingPulse = if ($typingAgeMs -lt 180) { 1.0 - ($typingAgeMs / 180.0) } else { 0.0 }
  $targetTilt = if ($lActive -and -not $rActive) { -4.8 } elseif ($rActive -and -not $lActive) { 4.8 } elseif ($typingPulse -gt 0) { $script:lastTypeSide * 3.6 * $typingPulse } else { 0.0 }
  $targetBob = if ($lActive -or $rActive) { 2.6 } else { $typingPulse * 1.8 }
  $script:bodyTiltCur += ($targetTilt - $script:bodyTiltCur) * 0.45
  $script:bodyBobCur += ($targetBob - $script:bodyBobCur) * 0.45

  [System.Windows.Controls.Canvas]::SetLeft($leftPawPads, $script:leftPawCurX - 6.0)
  [System.Windows.Controls.Canvas]::SetTop($leftPawPads, $script:leftPawCurY - 0.5)
  [System.Windows.Controls.Canvas]::SetLeft($rightPawPads, $script:rightPawCurX - 6.0)
  [System.Windows.Controls.Canvas]::SetTop($rightPawPads, $script:rightPawCurY - 0.5)

  if ($lActive) {
    [System.Windows.Controls.Canvas]::SetLeft($leftTapGlow, $script:leftPawCurX - 11.0)
    [System.Windows.Controls.Canvas]::SetTop($leftTapGlow, $script:leftPawCurY - 6.0)
    $leftTapGlow.Visibility = 'Visible'
    [System.Windows.Controls.Canvas]::SetLeft($leftTapPuff, $script:leftPawCurX - 18.0)
    [System.Windows.Controls.Canvas]::SetTop($leftTapPuff, $script:leftPawCurY - 12.0)
    $leftTapPuff.Visibility = 'Visible'
  } else {
    $leftTapGlow.Visibility = 'Collapsed'
    $leftTapPuff.Visibility = 'Collapsed'
  }
  if ($rActive) {
    [System.Windows.Controls.Canvas]::SetLeft($rightTapGlow, $script:rightPawCurX - 11.0)
    [System.Windows.Controls.Canvas]::SetTop($rightTapGlow, $script:rightPawCurY - 6.0)
    $rightTapGlow.Visibility = 'Visible'
    [System.Windows.Controls.Canvas]::SetLeft($rightTapPuff, $script:rightPawCurX + 10.0)
    [System.Windows.Controls.Canvas]::SetTop($rightTapPuff, $script:rightPawCurY - 12.0)
    $rightTapPuff.Visibility = 'Visible'
  } else {
    $rightTapGlow.Visibility = 'Collapsed'
    $rightTapPuff.Visibility = 'Collapsed'
  }

  if ($now -lt $script:typingHeartUntil) {
    $hProg = 1.0 - (($script:typingHeartUntil - $now).TotalMilliseconds / 700.0)
    [System.Windows.Controls.Canvas]::SetLeft($typingHeart, 166.0 + [Math]::Sin($hProg * 5.0) * 4.0)
    [System.Windows.Controls.Canvas]::SetTop($typingHeart, 48.0 - $hProg * 18.0)
    $typingHeart.Opacity = [Math]::Max(0.0, [Math]::Min(1.0, 1.15 - $hProg))
    $typingHeart.Visibility = 'Visible'
  } else {
    $typingHeart.Visibility = 'Collapsed'
  }
}

$catKeyboardDeck.Add_MouseLeftButtonDown({
  param($s, $e)
  $e.Handled = $true
  Begin-SmoothPointer $catKeyboardDeck 'kbd' $null
})
$catKeyboardDeck.Add_MouseMove({
  param($s, $e)
  if ($script:dragOwner -eq $catKeyboardDeck) { Move-SmoothPointer }
})
$catKeyboardDeck.Add_MouseLeftButtonUp({
  param($s, $e)
  $e.Handled = $true
  End-SmoothPointer
})
$catKeyboardDeck.ContextMenu = $petStage.ContextMenu

$menuKeyboardBtn.Add_Click({
  $script:keyboardVisible = -not $script:keyboardVisible
  if ($script:keyboardVisible) {
    $catKeyboardDeck.Visibility = 'Visible'
    $armCanvas.Visibility = 'Visible'
    $menuKeyboardBtn.Header = '隐藏猫咪键盘'
  } else {
    $catKeyboardDeck.Visibility = 'Collapsed'
    $armCanvas.Visibility = 'Collapsed'
    $menuKeyboardBtn.Header = '显示猫咪键盘'
  }
  Apply-MoodVisualState $script:activeMood
})

# 预构建最多 6 个高颜值毛玻璃会话胶囊
$script:slotList = New-Object System.Collections.ArrayList
for ($si = 0; $si -lt 6; $si++) {
  $slotXaml = @"
<Border xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        Visibility="Collapsed"
        Margin="0,4,0,0"
        Padding="10,6,7,6"
        MinWidth="236"
        MaxWidth="288"
        CornerRadius="14"
        Background="#EB141B26"
        BorderBrush="#77475569"
        BorderThickness="1"
        Cursor="Hand"
        ToolTip="点击直达此会话 · 按住可拖动整体位置">
  <Border.Effect>
    <DropShadowEffect BlurRadius="12" ShadowDepth="2" Opacity="0.28" Color="#000000"/>
  </Border.Effect>
  <Grid>
    <Grid.ColumnDefinitions>
      <ColumnDefinition Width="Auto"/>
      <ColumnDefinition Width="*"/>
      <ColumnDefinition Width="Auto"/>
      <ColumnDefinition Width="Auto"/>
    </Grid.ColumnDefinitions>
    <Ellipse Name="Dot" Grid.Column="0" Width="7.5" Height="7.5" Fill="#10B981" Margin="0,0,8,0" VerticalAlignment="Center"/>
    <TextBlock Name="Title" Grid.Column="1" Text="" Foreground="#F8FAFC" FontSize="11.5" FontWeight="SemiBold" TextTrimming="CharacterEllipsis" FontFamily="Microsoft YaHei UI, Segoe UI" VerticalAlignment="Center" Margin="0,0,8,0"/>
    <Border Name="Pill" Grid.Column="2" CornerRadius="7" Padding="6,1.5,6,1.5" Background="#2610B981" Margin="0,0,5,0" VerticalAlignment="Center">
      <TextBlock Name="State" Text="" Foreground="#6EE7B7" FontSize="10" FontWeight="SemiBold" MaxWidth="108" TextTrimming="CharacterEllipsis" FontFamily="Microsoft YaHei UI, Segoe UI"/>
    </Border>
    <Border Name="CloseWrap" Grid.Column="3" Width="18" Height="18" CornerRadius="9" Background="Transparent" VerticalAlignment="Center" Cursor="Hand" ToolTip="暂时隐藏该条（不关闭桌面宠物）">
      <TextBlock Name="Close" Text="✕" Foreground="#94A3B8" FontSize="9.5" FontWeight="Bold" HorizontalAlignment="Center" VerticalAlignment="Center"/>
    </Border>
  </Grid>
</Border>
"@
  $sReader = [System.Xml.XmlReader]::Create([System.IO.StringReader]::new($slotXaml))
  $sBorder = [System.Windows.Markup.XamlReader]::Load($sReader)
  $slotObj = @{
    border = $sBorder
    dot = $sBorder.FindName('Dot')
    title = $sBorder.FindName('Title')
    pill = $sBorder.FindName('Pill')
    state = $sBorder.FindName('State')
    closeWrap = $sBorder.FindName('CloseWrap')
    close = $sBorder.FindName('Close')
    baseBorderHex = '#77475569'
    cid = ''
  }

  $slotObj.closeWrap.Tag = $slotObj
  $slotObj.closeWrap.Add_MouseEnter({
    param($sender, $e)
    $o = $sender.Tag
    Set-Brush $o.closeWrap 'Background' '#38EF4444'
    Set-Brush $o.close 'Foreground' '#FCA5A5'
  })
  $slotObj.closeWrap.Add_MouseLeave({
    param($sender, $e)
    $o = $sender.Tag
    Set-Brush $o.closeWrap 'Background' '#00000000'
    Set-Brush $o.close 'Foreground' '#94A3B8'
  })
  $slotObj.closeWrap.Add_MouseLeftButtonDown({
    param($sender, $e)
    $e.Handled = $true
  })
  $slotObj.closeWrap.Add_MouseLeftButtonUp({
    param($sender, $e)
    $e.Handled = $true
    $obj = $sender.Tag
    if ($obj -and $obj.cid) {
      $dismissJson = @{ action = 'dismiss-session'; cid = $obj.cid } | ConvertTo-Json -Compress
      $obj.border.Visibility = 'Collapsed'
      $obj.cid = ''
      Invoke-Api 'POST' '/desktop-bar-action' $dismissJson | Out-Null
      Update-BarState
    }
  })

  $sBorder.Tag = $slotObj
  $sBorder.Add_MouseEnter({
    param($sender, $e)
    $o = $sender.Tag
    Set-Brush $o.border 'Background' '#F51E293B'
    Set-Brush $o.border 'BorderBrush' '#CC38BDF8'
  })
  $sBorder.Add_MouseLeave({
    param($sender, $e)
    $o = $sender.Tag
    Set-Brush $o.border 'Background' '#EB141B26'
    Set-Brush $o.border 'BorderBrush' $o.baseBorderHex
  })
  $sBorder.Add_MouseLeftButtonDown({
    param($sender, $e)
    $e.Handled = $true
    Begin-SmoothPointer $sender 'slot' $sender.Tag
  })
  $sBorder.Add_MouseMove({ Move-SmoothPointer })
  $sBorder.Add_MouseLeftButtonUp({
    param($sender, $e)
    $e.Handled = $true
    End-SmoothPointer
  })

  [void]$sessionsPanel.Children.Add($sBorder)
  [void]$script:slotList.Add($slotObj)
}

function Load-SpriteFrames([string]$path, [int]$count, [int]$delayMs = 85) {
  $frames = New-Object System.Collections.ArrayList
  if (-not $path -or -not (Test-Path -LiteralPath $path)) { return ,$frames }
  try {
    $bytes = [System.IO.File]::ReadAllBytes($path)
    $ms = New-Object System.IO.MemoryStream(,$bytes)
    $bmp = New-Object System.Windows.Media.Imaging.BitmapImage
    $bmp.BeginInit()
    $bmp.StreamSource = $ms
    $bmp.CreateOptions = [System.Windows.Media.Imaging.BitmapCreateOptions]::PreservePixelFormat
    $bmp.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
    $bmp.EndInit()
    $bmp.Freeze()
    $ms.Dispose()
    $safeCount = [Math]::Max(1, $count)
    $fw = [int][Math]::Floor($bmp.PixelWidth / $safeCount)
    $fh = [int]$bmp.PixelHeight
    if ($fw -gt 0 -and $fh -gt 0) {
      for ($i = 0; $i -lt $safeCount; $i++) {
        $rect = New-Object System.Windows.Int32Rect(($i * $fw), 0, $fw, $fh)
        $crop = New-Object System.Windows.Media.Imaging.CroppedBitmap($bmp, $rect)
        $fmt = New-Object System.Windows.Media.Imaging.FormatConvertedBitmap($crop, [System.Windows.Media.PixelFormats]::Pbgra32, $null, 0)
        $fmt.Freeze()
        [void]$frames.Add(@{ bmp = $fmt; delayMs = $delayMs })
      }
    }
  } catch {}
  return ,$frames
}

# 内置猫咪在键盘模式下使用去掉原画前爪的同帧素材。
function Load-MoodMediaSpec([string]$spec) {
  if (-not $spec) { return (New-Object System.Collections.ArrayList) }
  if ($spec -match '^sprite:(\d+):(.+)$') {
    $cnt = [int]$Matches[1]
    $sp = $Matches[2]
    $frames = Load-SpriteFrames $sp $cnt 75
    if ([System.IO.Path]::GetFileName($sp) -match '^siamese-(idle|thinking|success|fail|love)-sprite\.png$') {
      $keyboardSprite = $sp -replace '-sprite\.png$', '-keyboard-sprite.png'
      $keyboardFrames = Load-SpriteFrames $keyboardSprite $cnt 75
      if ($keyboardFrames.Count -eq $frames.Count) {
        for ($i = 0; $i -lt $frames.Count; $i++) {
          $frames[$i].keyboardBmp = $keyboardFrames[$i].bmp
        }
      }
    }
    return ,$frames
  }
  $frames = New-Object System.Collections.ArrayList
  if (-not (Test-Path -LiteralPath $spec)) { return ,$frames }
  try {
    $bytes = [System.IO.File]::ReadAllBytes($spec)
    $rawMs = New-Object System.IO.MemoryStream(,$bytes)
    $img = [System.Drawing.Image]::FromStream($rawMs)
    $dim = [System.Drawing.Imaging.FrameDimension]::Time
    $frameTotal = 1
    try { $frameTotal = [Math]::Max(1, $img.GetFrameCount($dim)) } catch { $frameTotal = 1 }
    $delayProp = $null
    try { $delayProp = $img.GetPropertyItem(0x5100) } catch { $delayProp = $null }

    for ($i = 0; $i -lt $frameTotal; $i++) {
      if ($frameTotal -gt 1) {
        try { [void]$img.SelectActiveFrame($dim, $i) } catch {}
      }
      $canvas = New-Object System.Drawing.Bitmap($img.Width, $img.Height, [System.Drawing.Imaging.PixelFormat]::Format32bppPArgb)
      $g = [System.Drawing.Graphics]::FromImage($canvas)
      $g.Clear([System.Drawing.Color]::Transparent)
      $g.DrawImage($img, 0, 0, $img.Width, $img.Height)
      $g.Dispose()

      $pngMs = New-Object System.IO.MemoryStream
      $canvas.Save($pngMs, [System.Drawing.Imaging.ImageFormat]::Png)
      $canvas.Dispose()
      $pngMs.Position = 0

      $wbmp = New-Object System.Windows.Media.Imaging.BitmapImage
      $wbmp.BeginInit()
      $wbmp.StreamSource = $pngMs
      $wbmp.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
      $wbmp.EndInit()
      $wbmp.Freeze()
      $pngMs.Dispose()

      $delayMs = 85
      if ($delayProp -and $delayProp.Value -and ($delayProp.Value.Length -ge (($i + 1) * 4))) {
        $rawDelay = [BitConverter]::ToInt32($delayProp.Value, $i * 4) * 10
        if ($rawDelay -ge 30 -and $rawDelay -le 500) { $delayMs = $rawDelay }
      }
      [void]$frames.Add(@{ bmp = $wbmp; delayMs = $delayMs })
    }
    $img.Dispose()
    $rawMs.Dispose()
  } catch {}
  return ,$frames
}

$script:defaultFrames = Load-SpriteFrames $SpritePath $SpriteFrameCount 85
$script:moodPaths = @{ idle = ''; thinking = ''; success = ''; fail = ''; love = '' }
$script:moodFrames = @{ idle = $script:defaultFrames; thinking = $script:defaultFrames; success = $script:defaultFrames; fail = $script:defaultFrames; love = $script:defaultFrames }
$script:frameIdx = 0
$script:frameAccumMs = 0
$script:bobPhase = 0
$script:isThinking = $false
$script:activeMood = 'idle'
$script:transientMood = ''
$script:transientUntil = [DateTime]::MinValue
$script:lastEventId = ''
$script:lastPreviewSeq = 0
$script:bubbleHideAt = [DateTime]::UtcNow.AddSeconds(3.4)
$script:quips = @('喵~ 摸摸头会呼噜撒娇，点下方任务条可直达会话')
$script:quipIdx = 0
$script:strokeDir = 0
$script:strokeLastX = -9999
$script:strokeCount = 0
$script:strokeResetAt = [DateTime]::MinValue

function Show-Bubble([string]$text, [double]$sec = 4.2) {
  if (-not $text) { return }
  $bubbleText.Text = $text
  $bubbleBorder.Visibility = 'Visible'
  $script:bubbleHideAt = [DateTime]::UtcNow.AddSeconds($sec)
}

function Get-CurrentFrameSet {
  $set = $script:moodFrames[$script:activeMood]
  if ($set -and $set.Count -gt 0) { return $set }
  return $script:defaultFrames
}

# 键盘模式复用表情帧里的脸、项圈和尾巴，胸口和前腿使用统一的动态轮廓。
function Set-PetFrame($frame) {
  $script:drawKeyboardCat = $script:keyboardVisible -and $null -ne $frame.keyboardBmp
  $bodyVisibility = if ($script:drawKeyboardCat) { 'Visible' } else { 'Collapsed' }
  $keyboardCatBody.Visibility = $keyboardCatLeftFur.Visibility = $keyboardCatRightFur.Visibility = $keyboardCatOutline.Visibility = $keyboardCatHead.Visibility = $bodyVisibility
  $armVisibility = if ($script:drawKeyboardCat) { 'Collapsed' } else { 'Visible' }
  $leftArmOutline.Visibility = $leftArmFill.Visibility = $rightArmOutline.Visibility = $rightArmFill.Visibility = $armVisibility
  if ($script:drawKeyboardCat) {
    $petImage.Source = $frame.keyboardBmp
    $petImage.Clip = $keyboardCatTailClip
    $keyboardCatHead.Source = $frame.keyboardBmp
  } else {
    $petImage.Source = $frame.bmp
    $petImage.Clip = $null
    $keyboardCatHead.Source = $null
  }
}

function Apply-MoodVisualState([string]$nextMood) {
  $changed = ($nextMood -ne $script:activeMood)
  $script:activeMood = $nextMood
  if ($changed) {
    $script:frameIdx = 0
    $script:frameAccumMs = 0
  }

  $frames = Get-CurrentFrameSet
  if ($frames -and $frames.Count -gt 0) {
    $petFallbackText.Visibility = 'Collapsed'
    $petImage.Visibility = 'Visible'
    $idx = $script:frameIdx % $frames.Count
    Set-PetFrame $frames[$idx]
  } else {
    Set-PetFrame $null
    $petImage.Visibility = 'Collapsed'
    $petFallbackText.Visibility = 'Visible'
  }

  if ($nextMood -eq 'success') {
    $moodHalo.Visibility = 'Visible'
    Set-Brush $moodHalo 'Fill' '#2A22C55E'
  } elseif ($nextMood -eq 'love') {
    $moodHalo.Visibility = 'Visible'
    Set-Brush $moodHalo 'Fill' '#2AF472B6'
  } elseif ($nextMood -eq 'fail') {
    $moodHalo.Visibility = 'Visible'
    Set-Brush $moodHalo 'Fill' '#28EF4444'
  } else {
    $moodHalo.Visibility = 'Collapsed'
  }
}

function Trigger-PetLove([bool]$withQuip) {
  $script:transientMood = 'love'
  $script:transientUntil = [DateTime]::UtcNow.AddSeconds(3.2)
  Apply-MoodVisualState 'love'
  if ($withQuip) {
    $list = $script:quips
    if ($list -and $list.Count -gt 0) {
      $msg = [string]$list[$script:quipIdx % $list.Count]
      $script:quipIdx++
      Show-Bubble $msg 4.0
    }
  } else {
    Show-Bubble '呼噜呼噜~ 好舒服喵 >ω<' 2.8
  }
}

Apply-MoodVisualState 'idle'

$bubbleBorder.Add_MouseLeftButtonDown({
  param($s, $e)
  $e.Handled = $true
  $bubbleBorder.Visibility = 'Collapsed'
})

function Render-SessionSlots {
  $list = @()
  if ($script:peekRecent) {
    $seenCids = @{}
    foreach ($r in $script:cachedAutoSessions) {
      if ($r -and $r.cid -and -not $seenCids.ContainsKey([string]$r.cid)) {
        $seenCids[[string]$r.cid] = $true
        $list += $r
      }
    }
    foreach ($r in $script:cachedRecentSessions) {
      if ($r -and $r.cid -and -not $seenCids.ContainsKey([string]$r.cid)) {
        $seenCids[[string]$r.cid] = $true
        $list += $r
      }
    }
  } else {
    $list = $script:cachedAutoSessions
  }
  $autoCidMap = @{}
  foreach ($ar in $script:cachedAutoSessions) {
    if ($ar -and $ar.cid) { $autoCidMap[[string]$ar.cid] = $true }
  }
  for ($i = 0; $i -lt $script:slotList.Count; $i++) {
    $slot = $script:slotList[$i]
    if ($i -lt $list.Count) {
      $row = $list[$i]
      $slot.cid = [string]$row.cid
      $slot.title.Text = [string]$row.title
      $slot.state.Text = [string]$row.statusText
      if ($row.isThinking -eq $true) {
        Set-Brush $slot.dot 'Fill' '#FBBF24'
        Set-Brush $slot.pill 'Background' '#2EF59E0B'
        Set-Brush $slot.state 'Foreground' '#FDE68A'
        $slot.baseBorderHex = '#AA92400E'
      } elseif ($row.outcome -eq 'fail') {
        Set-Brush $slot.dot 'Fill' '#F87171'
        Set-Brush $slot.pill 'Background' '#2EEF4444'
        Set-Brush $slot.state 'Foreground' '#FECACA'
        $slot.baseBorderHex = '#AA991B1B'
      } else {
        Set-Brush $slot.dot 'Fill' '#34D399'
        Set-Brush $slot.pill 'Background' '#2410B981'
        Set-Brush $slot.state 'Foreground' '#A7F3D0'
        $slot.baseBorderHex = '#77475569'
      }
      if (-not $slot.border.IsMouseOver) {
        Set-Brush $slot.border 'BorderBrush' $slot.baseBorderHex
      }
      $canDismiss = $autoCidMap.ContainsKey([string]$row.cid)
      $slot.closeWrap.Visibility = if ($canDismiss) { 'Visible' } else { 'Collapsed' }
      $slot.border.Visibility = 'Visible'
    } else {
      $slot.cid = ''
      $slot.border.Visibility = 'Collapsed'
    }
  }
}

function Toggle-SessionsFold {
  $script:peekRecent = -not $script:peekRecent
  if ($script:peekRecent) {
    $script:peekUntil = [DateTime]::UtcNow.AddSeconds(20)
    $quickFoldText.Text = '▴'
    $menuCollapseBtn.Header = '收起近期会话列表'
  } else {
    $quickFoldText.Text = '▾'
    $menuCollapseBtn.Header = '展开近期会话列表'
  }
  Render-SessionSlots
}

$menuCollapseBtn.Add_Click({ Toggle-SessionsFold })
$quickFoldBtn.Add_MouseLeftButtonDown({ param($s, $e) $e.Handled = $true })
$quickFoldBtn.Add_MouseLeftButtonUp({ param($s, $e) $e.Handled = $true; Toggle-SessionsFold })

$menuRestoreBtn.Add_Click({
  Invoke-Api 'POST' '/desktop-bar-action' '{"action":"restore-sessions"}' | Out-Null
  Update-BarState
})
$quickRestoreBtn.Add_MouseLeftButtonDown({ param($s, $e) $e.Handled = $true })
$quickRestoreBtn.Add_MouseLeftButtonUp({
  param($s, $e)
  $e.Handled = $true
  Invoke-Api 'POST' '/desktop-bar-action' '{"action":"restore-sessions"}' | Out-Null
  Update-BarState
})

$menuClosePetBtn.Add_Click({
  Invoke-Api 'POST' '/desktop-bar-action' '{"action":"close"}' | Out-Null
  $win.Close()
})

$rootStack.Add_MouseEnter({ $hoverTools.Visibility = 'Visible' })
$rootStack.Add_MouseLeave({ $hoverTools.Visibility = 'Collapsed' })

$petStage.Add_MouseEnter({ $script:petHovered = $true })
$petStage.Add_MouseLeave({
  $script:petHovered = $false
  $script:strokeLastX = -9999
})

$petStage.Add_MouseLeftButtonDown({
  param($s, $e)
  $e.Handled = $true
  Begin-SmoothPointer $petStage 'pet' $null
})

$petStage.Add_MouseMove({
  param($s, $e)
  if ($script:dragOwner) {
    Move-SmoothPointer
    return
  }
  # 来回轻扫“撸猫”手势检测（无需点击即可触发呼噜撒娇！）
  $pos = $e.GetPosition($petStage)
  $now = [DateTime]::UtcNow
  if ($now -gt $script:strokeResetAt) {
    $script:strokeCount = 0
    $script:strokeDir = 0
  }
  if ($script:strokeLastX -gt -9000) {
    $dx = $pos.X - $script:strokeLastX
    if ([Math]::Abs($dx) -gt 11) {
      $dir = if ($dx -gt 0) { 1 } else { -1 }
      if ($script:strokeDir -ne 0 -and $dir -ne $script:strokeDir) {
        $script:strokeCount++
        $script:strokeResetAt = $now.AddMilliseconds(900)
        if ($script:strokeCount -ge 3) {
          $script:strokeCount = 0
          Trigger-PetLove $false
        }
      }
      $script:strokeDir = $dir
      $script:strokeLastX = $pos.X
    }
  } else {
    $script:strokeLastX = $pos.X
    $script:strokeResetAt = $now.AddMilliseconds(900)
  }
})

$petStage.Add_MouseLeftButtonUp({
  param($s, $e)
  $e.Handled = $true
  End-SmoothPointer
})

function Update-BarState {
  $raw = Invoke-Api 'GET' '/desktop-bar-state'
  if (-not $raw) { return }
  try {
    $data = $raw | ConvertFrom-Json
    if ($data.ok -ne $true) { return }
    if ($data.showDesktopBar -eq $false) {
      $win.Close()
      return
    }

    if ($script:peekRecent -and [DateTime]::UtcNow -gt $script:peekUntil -and -not $rootStack.IsMouseOver) {
      $script:peekRecent = $false
      $quickFoldText.Text = '▾'
      $menuCollapseBtn.Header = '展开近期会话列表'
    }
    $script:cachedAutoSessions = if ($data.sessions) { @($data.sessions) } else { @() }
    $script:cachedRecentSessions = if ($data.recentSessions) { @($data.recentSessions) } else { @() }
    Render-SessionSlots

    $dc = 0
    try { $dc = [int]$data.dismissedCount } catch { $dc = 0 }
    $menuRestoreBtn.Header = if ($dc -gt 0) { "恢复已隐藏会话条 ($dc)" } else { "恢复已隐藏会话条" }
    $menuRestoreBtn.IsEnabled = ($dc -gt 0)
    $quickRestoreBtn.Visibility = if ($dc -gt 0) { 'Visible' } else { 'Collapsed' }

    if ($data.petQuips -and $data.petQuips.Count -gt 0) {
      $script:quips = @($data.petQuips)
    }

    if ($data.moodMedia) {
      foreach ($mKey in @('idle', 'thinking', 'success', 'fail', 'love')) {
        $nextSpec = ''
        try { $nextSpec = [string]($data.moodMedia.$mKey) } catch { $nextSpec = '' }
        if ($nextSpec -ne $script:moodPaths[$mKey]) {
          $script:moodPaths[$mKey] = $nextSpec
          if ($nextSpec) {
            $loaded = Load-MoodMediaSpec $nextSpec
            if ($loaded -and $loaded.Count -gt 0) {
              $script:moodFrames[$mKey] = $loaded
            } else {
              $script:moodFrames[$mKey] = $script:defaultFrames
            }
          } else {
            $script:moodFrames[$mKey] = $script:defaultFrames
          }
          if ($script:activeMood -eq $mKey) {
            Apply-MoodVisualState $mKey
          }
        }
      }
    }

    $script:isThinking = ($data.isThinking -eq $true)
    $now = [DateTime]::UtcNow

    $pSeq = 0
    try { $pSeq = [int]$data.previewSeq } catch { $pSeq = 0 }
    if ($pSeq -gt 0 -and $pSeq -ne $script:lastPreviewSeq) {
      $script:lastPreviewSeq = $pSeq
      $pMood = if ($data.previewMood) { [string]$data.previewMood } else { 'success' }
      $script:transientMood = $pMood
      $script:transientUntil = $now.AddSeconds(5.0)
      if ($data.previewBubble) {
        Show-Bubble ([string]$data.previewBubble) 4.5
      }
    }

    $evId = if ($data.taskEventId) { [string]$data.taskEventId } else { '' }
    if ($evId -and $evId -ne $script:lastEventId) {
      $hadPrev = [bool]$script:lastEventId
      $script:lastEventId = $evId
      if ($hadPrev -and -not $script:isThinking) {
        $evMood = if ($data.taskOutcome -eq 'fail') { 'fail' } else { 'success' }
        $script:transientMood = $evMood
        $script:transientUntil = $now.AddSeconds(5.5)
        if ($data.eventBubble) {
          Show-Bubble ([string]$data.eventBubble) 5.0
        }
      }
    }

    $desired = if ($now -lt $script:transientUntil -and $script:transientMood) {
      $script:transientMood
    } elseif ($script:isThinking) {
      'thinking'
    } else {
      'idle'
    }
    if ($desired -ne $script:activeMood) {
      Apply-MoodVisualState $desired
    }
  } catch {}
}

$animTimer = New-Object System.Windows.Threading.DispatcherTimer
$animTimer.Interval = [TimeSpan]::FromMilliseconds(25)
$animTimer.Add_Tick({
  $script:bobPhase++
  $now = [DateTime]::UtcNow

  Update-CatKeyboard

  $desired = if ($now -lt $script:transientUntil -and $script:transientMood) {
    $script:transientMood
  } elseif ($script:isThinking) {
    'thinking'
  } else {
    'idle'
  }
  if ($desired -ne $script:activeMood) {
    Apply-MoodVisualState $desired
  }

  $typingAgeMs = ($now - $script:lastTypePulseAt).TotalMilliseconds
  $isTypingHot = ($script:keyboardVisible -and $typingAgeMs -lt 600)
  Update-CatKeyboardPose

  $frames = Get-CurrentFrameSet
  if ($frames -and $frames.Count -gt 1) {
    $curItem = $frames[$script:frameIdx % $frames.Count]
    $baseStepMs = if ($curItem.delayMs) { [int]$curItem.delayMs } else { 80 }
    $stepMs = if ($isTypingHot) { [Math]::Max(42, [int]($baseStepMs * 0.62)) } else { $baseStepMs }
    $script:frameAccumMs += 25
    if ($script:frameAccumMs -ge $stepMs) {
      $script:frameAccumMs = 0
      $script:frameIdx = ($script:frameIdx + 1) % $frames.Count
      Set-PetFrame $frames[$script:frameIdx]
    }
  }

  if ($bubbleBorder.Visibility -eq 'Visible' -and $now -gt $script:bubbleHideAt) {
    $bubbleBorder.Visibility = 'Collapsed'
  }
})

$timer = New-Object System.Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(1200)
$timer.Add_Tick({
  try {
    $p = Get-Process -Id $ParentPid -ErrorAction SilentlyContinue
    if (-not $p) {
      $win.Close()
      return
    }
  } catch {
    $win.Close()
    return
  }
  Update-BarState
})

$win.Add_Loaded({
  [void][CrWinFocus]::PollKeyStates($script:vkPollArray)
  Update-BarState
  $animTimer.Start()
  $timer.Start()
})

$win.Add_Closed({
  $animTimer.Stop()
  $timer.Stop()
})

[void]$win.ShowDialog()
`;
}

/**
 * 管理 Windows 独立置顶桌面宠物+多会话任务悬浮条子进程生命周期
 */
export function createDesktopBarManager(options = {}) {
  const dataDir = options.dataDir || '';
  const pluginRoot = options.pluginRoot || '';
  const platform = options.platform || process.platform;
  const spawnImpl = options.spawnImpl || spawn;
  const controlPort = Number(options.controlPort || 0);
  const controlToken = String(options.controlToken || '');

  let child = null;
  let stopped = false;
  let lastWanted = false;

  function ensureScriptFile() {
    if (!dataDir) return { scriptPath: '', updated: false };
    const runtimeDir = path.join(dataDir, 'runtime');
    fs.mkdirSync(runtimeDir, { recursive: true });
    const scriptPath = path.join(runtimeDir, 'desktop-bar.ps1');
    const content = `\uFEFF${buildDesktopBarPsScript()}`;
    let updated = false;
    try {
      const prev = fs.existsSync(scriptPath) ? fs.readFileSync(scriptPath, 'utf8') : '';
      if (prev !== content) {
        fs.writeFileSync(scriptPath, content, 'utf8');
        updated = true;
      }
    } catch {
      fs.writeFileSync(scriptPath, content, 'utf8');
      updated = true;
    }
    return { scriptPath, updated };
  }

  function resolveSpritePath() {
    if (!pluginRoot) return '';
    const candidate = path.join(pluginRoot, 'assets', 'tieshankao-sprite.png');
    return fs.existsSync(candidate) ? candidate : '';
  }

  function stop() {
    stopped = true;
    lastWanted = false;
    if (child && !child.killed) {
      try {
        child.kill();
      } catch {}
    }
    child = null;
  }

  function syncSettings(settings = {}) {
    if (stopped || platform !== 'win32') return false;
    const want = Boolean(settings.enabled !== false && settings.showDesktopBar === true);
    lastWanted = want;

    if (!want) {
      if (child && !child.killed) {
        try {
          child.kill();
        } catch {}
      }
      child = null;
      return false;
    }

    if (!controlPort || !controlToken || !dataDir) {
      return false;
    }

    const { scriptPath, updated } = ensureScriptFile();
    if (child && !child.killed) {
      if (!updated) return true;
      try {
        child.kill();
      } catch {}
      child = null;
    }

    const posX = Number.isFinite(Number(settings.desktopBarPos?.x)) && settings.desktopBarPos?.x !== null
      ? Math.round(Number(settings.desktopBarPos.x))
      : -99999;
    const posY = Number.isFinite(Number(settings.desktopBarPos?.y)) && settings.desktopBarPos?.y !== null
      ? Math.round(Number(settings.desktopBarPos.y))
      : -99999;
    const spritePath = resolveSpritePath();

    const proc = spawnImpl(
      'powershell.exe',
      [
        '-NoProfile',
        '-STA',
        '-WindowStyle',
        'Hidden',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        scriptPath,
        '-ControlPort',
        String(controlPort),
        '-ControlToken',
        controlToken,
        '-ParentPid',
        String(process.pid),
        '-SpritePath',
        spritePath,
        '-SpriteFrameCount',
        '23',
        '-InitX',
        String(posX),
        '-InitY',
        String(posY),
      ],
      {
        stdio: 'ignore',
        windowsHide: true,
      }
    );
    child = proc;
    proc.on?.('exit', () => {
      if (child === proc) child = null;
    });
    proc.on?.('error', () => {
      if (child === proc) child = null;
    });
    return true;
  }

  return {
    syncSettings,
    stop,
    isRunning: () => Boolean(child && !child.killed),
    isWanted: () => lastWanted,
  };
}
